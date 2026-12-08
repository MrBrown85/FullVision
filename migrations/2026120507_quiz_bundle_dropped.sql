-- A quiz piece's dropped points and the students with an answer still to assess, in the class bundle and on the
-- student page (2026-12-05, revised 2026-12-08 after review). NOT APPLIED. A2 of the quiz card fixes (PR 2456),
-- after 2026120501 (quiz_question.for_everyone, quiz_review), 2026120502 (get_class_bundle as live has it) and
-- 2026120505 (note_quiz_answer takes the class's lock). 2026120506, 2026120601 and 2026120701, applied since it was
-- written, change nothing it reads or patches: the fingerprints were taken again on live.
--
-- == What broke, and why this file ==
-- Decision 8 (docs/decisions/2026-12-05-quiz-grading-math.md): a question dropped for everyone lowers the quiz's
-- total for everyone, so a 13-point quiz with a 1-point question dropped is out of 12, and no student has an own
-- total for it. The app kept that by changing the piece's max_points from the quiz card, which is grade math outside
-- calc.js and can apply twice from two devices; the change was taken out (PR 2404). Worked out instead from the quiz
-- on the card alone, the total read 12 only where the quiz is loaded (Assignments, the Dashboard's Inbox) and 13 in
-- the Gradebook, Reports, print, export, on the phone and on the student page. Return had the same gap: a student
-- whose Text answer still waits is left out of a Return only where the quiz is loaded. The class bundle, which every
-- teacher screen has, and the student page's own read now carry the dropped points, worked out from the quiz's rows
-- each time they are read; the bundle carries who waits. Nothing is stored.
--
-- == What it changes that exists ==
--   public.get_class_bundle   each assessment gains two keys (a client that does not read them is unaffected):
--       quiz_dropped_points   the points of the piece's quiz questions dropped for everyone (not archived), or null
--                             when none is. calc.js's pieceTotal takes it off max_points for the piece's total.
--       quiz_assessing        the students (their index in the bundle's students, as score_rows has them) with a
--                             Text answer still to assess on a sent try: no points given, the question not archived
--                             and not dropped or given full points for everyone, and no Doesn't Count, Count As
--                             Right, Change Points or Points for This Answer on it; never one marked Not Submitted
--                             or Excused on the piece. Null when none. Never on a Complete/Incomplete piece (score_mode
--                             complete), which marks no answer. As shared/grader-quiz.js reads a quiz.
--     Patched in place behind its live md5 (migrations/baseline), one exact edit.
--   student_submit.page       each piece gains quiz_dropped_points, the same sum, so the student page's total is
--                             the teacher's (12 / 12, never 12 / 13). The student-submit edge function passes it on
--                             (supabase/functions/student-submit/card-routes.ts); until that is deployed the page
--                             reads the piece's max_points as before. One exact edit, behind its live md5.
--   public.review_quiz_answer takes the class's lock (_grade_return_lock_first) before it writes its row, as
--                             note_quiz_answer does since 2026120505. The quiz_review triggers below take the same
--                             lock after the row: a note and an override on one answer at the same moment would
--                             otherwise each wait on the other, and one would end in a deadlock. Nothing else in it
--                             changes. One exact edit, behind its live md5.
--   public.save_quiz and public.set_quiz_question_for_everyone take the class's lock right after the quiz's row,
--                             before any competency or question row, as confirm_quiz and note_quiz_answer do: the
--                             quiz_question triggers below take it after a question's row, and update_assessment
--                             (changing a piece's competencies) holds it while it waits on those rows, so a Save that
--                             changes a question's points, or Drop This Question, would otherwise deadlock with it.
--                             Nothing else in either changes. Exact edits (two in save_quiz), behind their live md5s.
--   public._assessment_draft_guard (the trigger on an Unassign) takes the piece's quiz row (for no key update) before
--                             the class's lock: an Unassign that also moves the due date past the quiz's Until day
--                             updates that row after taking the class's lock, while a Save holds the row and waits on
--                             the class's lock. Nothing else in it changes. One exact edit, behind its live md5.
--   Short Answer: quiz_assessing counts Text answers only. A Short Answer the key does not take also waits in
--     calc.js, but that needs the key's spelling rules in SQL; Short Answer is behind the quizTypes build switch
--     (off) and live has none (2026-12-07). It is owed before quizTypes turns on (docs/status/quizzes.md).
--
-- == What it adds ==
-- Six triggers, so a teacher's change that moves either key moves the class's version and a device reads the bundle
-- again (get_class_bundle answers not_modified while the version is the same). Each is the existing
-- _touch_course_sync_cursor_from_trigger('gradebook', 'assessment'), as assessment_tag has it. Each update trigger
-- fires only when a column it watches changes value, never because the column is in the SET list:
--   course_sync_cursor_quiz_question_gradebook       quiz_question: points, kind, archived_at or for_everyone
--                                                    changed (Drop This Question, Full Points, a Save that changes
--                                                    one). save_quiz sets points and kind on every Save; an
--                                                    unchanged question moves nothing.
--   course_sync_cursor_quiz_question_gone_gradebook  quiz_question: a question deleted (save_quiz).
--   course_sync_cursor_quiz_answer_gradebook         quiz_answer: given_points changed (mark_quiz_answer, on a sent
--                                                    try). student_submit.quiz_save sets given_points = null on every
--                                                    save, on a try not sent, where it is always null: it moves
--                                                    nothing.
--   course_sync_cursor_quiz_review_gradebook         quiz_review: reason changed (review_quiz_answer).
--   course_sync_cursor_quiz_review_added_gradebook   quiz_review: a row added with a reason (review_quiz_answer).
--   course_sync_cursor_quiz_review_gone_gradebook    quiz_review: a row with a reason removed. A note alone
--                                                    (note_quiz_answer) moves nothing.
-- Every teacher writer that fires one holds the class's lock before any row it locks (the patches above). No student
-- quiz path fires one (other student paths, such as seen, reflect and sending work, take the class's lock on their
-- own, as before, and touch no quiz row): a student writes only quiz_attempt (no trigger) and the answers of a try not sent (given_points stays
-- null). confirm_quiz takes the class's lock and then each student's quiz lock, so a student quiz path that took the
-- class's lock after its quiz lock could deadlock with it. A try sent after the bundle was
-- read shows in quiz_assessing at the next read that any teacher write in the class causes, or the next sign-in.
--
-- == What it does to existing rows ==
-- Nothing. No row is written; the triggers fire only on later writes.
--
-- == What applying it accepts ==
-- Each read of the bundle reads the class's quiz questions, tries, answers, reviews and statuses once more (small
-- subqueries an assessment, on indexed keys); each read of the student page reads each listed piece's questions once
-- more. A teacher's write that changes either key moves the class's version, as a score write does: another device
-- reads the bundle again. A student's save or send moves nothing: a Return made from the Gradebook or the phone
-- before any other write in the class can still include a student whose new try has a Text answer waiting (the
-- Assignments page checks the quiz itself). In a class that holds grades until Return, a dropped question changes
-- the total the student page shows at once, as a change of the piece's Out of does.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns the six functions it
-- patches and the three quiz tables; each of the six is the one it was tested against or as this file leaves it (a
-- second run); the trigger function it calls and the class's lock are live's; the columns it reads are there. Its
-- last step checks everything came out as written, grants included.
--
-- == What it does not depend on ==
-- Collation, locale, time zone: the students are ordered by their index (an integer), nothing is printed or
-- parsed. Version: the guard stops on anything but 17. Search path: the file sets its own and each function pins its
-- own (every name in the edits is schema-qualified, or the function's own enr, asm and a). The applying role: its
-- ownership is checked; no grant changes. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- quiz_question, quiz_answer and quiz_review: share row exclusive while each trigger is made, for a moment. A save in
-- flight is waited for up to five seconds; past that the file stops with "lock timeout" and nothing is applied: run
-- it again. Once applied, an override (review_quiz_answer), points given on a Text answer (mark_quiz_answer), Drop
-- This Question or Full Points (set_quiz_question_for_everyone) and every Save of a quiz (save_quiz) take the class's
-- lock, as a score save does; an Unassign of a piece with a quiz waits for a Save of that quiz in progress.
-- Left as it is, and rare: a class deleted outright (clear_data, the retention clean-up) while one of its quizzes is
-- being saved can end one of the two with a deadlock, which the app's retry answers.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-05-quiz-bundle-dropped.md).
--   0. local-test/quiz-bundle-dropped-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-bundle-dropped-live-precheck.sql, read-only. Expected: only the count rows.
--   2. This whole file as one migration named quiz_bundle_dropped.
--   3. local-test/quiz-bundle-dropped-live-postcheck.sql. Every row ok.
--   4. After this pull request merges, deploy the student-submit edge function from main (it passes
--      quiz_dropped_points on), never from this branch: other pull requests change student-submit too. First check
--      that the version live runs is the one main had before this change.
--   5. migrations/baseline/, docs/schema.generated.sql and schema.sql in this pull request are as live will be
--      after the apply; CI's checks job compares them with live.
-- Undo: local-test/quiz-bundle-dropped-undo.sql. It puts the six functions back byte for byte and drops the six
-- triggers. It deletes nothing. The edge function needs no undo: it passes on only what the database sends.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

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
    if (select proowner from pg_proc where oid = to_regprocedure('public.get_class_bundle(uuid,bigint)')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.quiz_question')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.quiz_answer')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.quiz_review')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('student_submit.page(text,uuid,text)')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public.save_quiz(uuid,jsonb,uuid)')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public.set_quiz_question_for_everyone(uuid,text,uuid)')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public._assessment_draft_guard()')) is distinct from _me then
        raise exception 'Run this as the owner of the six functions it patches and the quiz tables (% is not). Nothing was changed.', current_user;
    end if;
    -- The trigger function the triggers call and the class's lock, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
            ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Patched in place: as live has it, or as this file leaves it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.get_class_bundle(uuid,bigint)', '9f9e33b40a8761d6573f8c785bf58831', '34f907b4d3dc6f442f37e4f82267fd55'),
            ('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', '2ce2ba55fc43a4d312e5023b589a195b', '387dae89b22a94ae607f54ee8d18c96c'),
            ('student_submit.page(text,uuid,text)', 'b7a634670f440fb67b6470a2c94f8154', '446c4bba14ce21ba775f453fa6b4ed34'),
            ('public.save_quiz(uuid,jsonb,uuid)', '120f34d32d38203d2259d8df0078afe4', '450b803d67b609db84966c21a7af3fe7'),
            ('public.set_quiz_question_for_everyone(uuid,text,uuid)', 'c40080474dd74123ff4d3247142ab784', 'bf5e7f9eff36a09e330e5fe3ff8fa3b8'),
            ('public._assessment_draft_guard()', '5d9bedb5d58db88a59471b836ce6991c', '31eca49f234aab74ef77949c0eba75b5')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- The columns the bundle and the triggers read.
    for _f in
        select * from (values
            ('public.quiz_question', array['assessment_id', 'points', 'kind', 'archived_at', 'for_everyone']),
            ('public.quiz_attempt', array['id', 'assessment_id', 'enrollment_id', 'sent_at']),
            ('public.quiz_answer', array['attempt_id', 'question_id', 'assessment_id', 'given_points']),
            ('public.quiz_review', array['attempt_id', 'question_id', 'assessment_id', 'reason']),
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

-- == 1. get_class_bundle: two keys on each assessment, one exact edit to the live definition ==
do $patch$
declare
    _def   text := pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)'));
    _from  text := $a$'students_see_factored', asm.students_see_factored$a$;
    _to    text := $b$'students_see_factored', asm.students_see_factored,
                       -- A quiz piece (2026120507): its points dropped for everyone, and the students (their ix) with
                       -- a Text answer still to assess, as shared/calc.js marks one.
                       'quiz_dropped_points', (
                           select sum(q.points) from public.quiz_question q
                            where q.assessment_id = asm.id and q.archived_at is null and q.for_everyone = 'dropped'),
                       'quiz_assessing', (
                           select jsonb_agg(w.ix order by w.ix) from (
                               select distinct enr.ix
                                 from public.quiz_attempt t
                                 join enr on enr.id = t.enrollment_id
                                 join public.quiz_answer an on an.attempt_id = t.id
                                 join public.quiz_question q on q.id = an.question_id
                                 left join public.quiz_review v on v.attempt_id = t.id and v.question_id = q.id
                                where t.assessment_id = asm.id and t.sent_at is not null
                                  and asm.score_mode is distinct from 'complete'
                                  and q.kind = 'text' and q.archived_at is null and q.for_everyone is null
                                  and an.given_points is null and v.reason is null
                                  -- Not one marked Not Submitted or Excused here, whom no Return gives a grade.
                                  and not exists (select 1 from public.score sc where sc.enrollment_id = t.enrollment_id
                                                     and sc.assessment_id = asm.id and sc.status in ('NS', 'EXC'))) w)$b$;
    _hits  int;
begin
    if position('quiz_dropped_points' in _def) > 0 then
        return;  -- as this file leaves it (the guard checked its md5)
    end if;
    _hits := (length(_def) - length(replace(_def, _from, ''))) / length(_from);
    if _hits <> 1 then
        raise exception 'get_class_bundle has % matches for "%", expected 1. Nothing was changed.', _hits, _from;
    end if;
    execute replace(_def, _from, _to);
end
$patch$;

-- == 2. review_quiz_answer takes the class's lock before its row, as note_quiz_answer does (2026120505) ==
-- The quiz_review trigger below takes the class's lock (_touch_course_sync_cursor updates the same row
-- _grade_return_lock holds). review_quiz_answer would take it after writing its row, and note_quiz_answer takes it
-- before writing the same row: a note and an override on one answer at the same moment would each wait on the
-- other, and PostgreSQL would end one with a deadlock. Taken first here, the two queue on the class's lock.
do $patch$
declare
    _def   text := pg_get_functiondef(to_regprocedure('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)'));
    _from  text := $a$    select x.points into _q from quiz_question x where x.id = p_question_id and x.assessment_id = _t.assessment_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;$a$;
    _to    text := $b$    select x.points into _q from quiz_question x where x.id = p_question_id and x.assessment_id = _t.assessment_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    -- 2026120507: the class's lock before the row, as note_quiz_answer takes it (the quiz_review trigger takes it too).
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = _t.assessment_id));$b$;
    _hits  int;
begin
    if position('2026120507' in _def) > 0 then
        return;  -- as this file leaves it (the guard checked its md5)
    end if;
    _hits := (length(_def) - length(replace(_def, _from, ''))) / length(_from);
    if _hits <> 1 then
        raise exception 'review_quiz_answer has % matches for "%", expected 1. Nothing was changed.', _hits, _from;
    end if;
    execute replace(_def, _from, _to);
end
$patch$;

-- == 3. student_submit.page: the same dropped points on each piece, so the student page's total is the teacher's ==
do $patch$
declare
    _def   text := pg_get_functiondef(to_regprocedure('student_submit.page(text,uuid,text)'));
    _from  text := $a$'students_see_factored', a.students_see_factored,$a$;
    _to    text := $b$'students_see_factored', a.students_see_factored,
                           -- 2026120507: a quiz piece's points dropped for everyone, as get_class_bundle sends them.
                           'quiz_dropped_points', (select sum(q.points) from public.quiz_question q
                                                    where q.assessment_id = a.id and q.archived_at is null
                                                      and q.for_everyone = 'dropped'),$b$;
    _hits  int;
begin
    if position('2026120507' in _def) > 0 then
        return;  -- as this file leaves it (the guard checked its md5)
    end if;
    _hits := (length(_def) - length(replace(_def, _from, ''))) / length(_from);
    if _hits <> 1 then
        raise exception 'student_submit.page has % matches for "%", expected 1. Nothing was changed.', _hits, _from;
    end if;
    execute replace(_def, _from, _to);
end
$patch$;

-- == 4. save_quiz and set_quiz_question_for_everyone take the class's lock before a question's row; an Unassign
--       takes the quiz's row before the class's lock ==
-- The quiz_question triggers below take the class's lock after a question's row. Taken there, a Save that changes a
-- question's points (holding the quiz and the piece's competencies) or Drop This Question (holding its question)
-- would wait on the class's lock while update_assessment, changing the piece's competencies, holds it and waits on
-- those rows: a deadlock. Each now takes the class's lock right after the quiz's row, before any competency or
-- question, as confirm_quiz and note_quiz_answer do (2026120505): the piece, the quiz, the class, then rows.
-- update_assessment Unassigning a piece (is_draft false to true) takes the class's lock in the trigger
-- assessment_draft_guard before the row's update, and with the due date moved past the quiz's Until day,
-- assessment_due_moves_quiz then updates the quiz's row: against a Save holding that row and waiting on the class's
-- lock, a deadlock. _assessment_draft_guard now takes the quiz's row (for no key update, as that update does) first.
do $patch$
declare
    _e     record;
    _def   text;
    _hits  int;
begin
    for _e in
        select * from (values
            ('public.save_quiz(uuid,jsonb,uuid)',
             $a$        perform 1 from quiz where assessment_id = p_assessment_id for update;$a$,
             $b$        perform 1 from quiz where assessment_id = p_assessment_id for update;
        -- 2026120507: the class's lock after the quiz's row, before any question (the quiz_question triggers take it).
        perform _grade_return_lock_first((select a.course_id from assessment a where a.id = p_assessment_id));$b$),
            ('public.save_quiz(uuid,jsonb,uuid)',
             $a$    select z.updated_at into _was from quiz z where z.assessment_id = p_assessment_id for update;$a$,
             $b$    select z.updated_at into _was from quiz z where z.assessment_id = p_assessment_id for update;
    -- 2026120507: the class's lock after the quiz's row, before any competency or question.
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = p_assessment_id));$b$),
            ('public.set_quiz_question_for_everyone(uuid,text,uuid)',
             $a$    perform 1 from quiz where assessment_id = _a for key share;$a$,
             $b$    perform 1 from quiz where assessment_id = _a for key share;
    -- 2026120507: the class's lock before the question's row (the quiz_question triggers take it).
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = _a));$b$),
            ('public._assessment_draft_guard()',
             $a$    perform _grade_return_lock(new.course_id);$a$,
             $b$    -- 2026120507: the piece's quiz row first. save_quiz holds that row, then takes the class's lock; an
    -- Unassign that moves the due date past the quiz's Until day updates the row after this (assessment_due_moves_quiz).
    perform 1 from quiz where assessment_id = new.id for no key update;
    perform _grade_return_lock(new.course_id);$b$)
        ) as v(sig, edit_from, edit_to)
    loop
        _def := pg_get_functiondef(to_regprocedure(_e.sig));
        continue when position(_e.edit_to in _def) > 0;  -- as this file leaves it (the guard checked its md5)
        _hits := (length(_def) - length(replace(_def, _e.edit_from, ''))) / length(_e.edit_from);
        if _hits <> 1 then
            raise exception '% has % matches for "%", expected 1. Nothing was changed.', _e.sig, _hits, _e.edit_from;
        end if;
        execute replace(_def, _e.edit_from, _e.edit_to);
    end loop;
end
$patch$;

-- == 5. The triggers: a teacher's change that moves either key moves the class's version ==
-- Each update trigger fires only when a column it watches changes value, not whenever the column is in the SET
-- list: student_submit.quiz_save sets given_points = null on every save, and save_quiz sets points and kind on
-- every Save. A student's quiz path never changes a watched column (given_points is set only by mark_quiz_answer, on
-- a sent try; a student writes only to a try not sent, where it is always null), so it takes no class's lock here
-- (confirm_quiz takes the class's lock, then each student's quiz lock; a student's save takes the quiz lock).
drop trigger if exists course_sync_cursor_quiz_question_gradebook on public.quiz_question;
create trigger course_sync_cursor_quiz_question_gradebook
    after update of points, kind, archived_at, for_everyone on public.quiz_question
    for each row
    when (old.points is distinct from new.points or old.kind is distinct from new.kind
          or old.archived_at is distinct from new.archived_at or old.for_everyone is distinct from new.for_everyone)
    execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'assessment');
drop trigger if exists course_sync_cursor_quiz_question_gone_gradebook on public.quiz_question;
create trigger course_sync_cursor_quiz_question_gone_gradebook
    after delete on public.quiz_question
    for each row execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'assessment');
drop trigger if exists course_sync_cursor_quiz_answer_gradebook on public.quiz_answer;
create trigger course_sync_cursor_quiz_answer_gradebook
    after update of given_points on public.quiz_answer
    for each row when (old.given_points is distinct from new.given_points)
    execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'assessment');
drop trigger if exists course_sync_cursor_quiz_review_gradebook on public.quiz_review;
create trigger course_sync_cursor_quiz_review_gradebook
    after update of reason on public.quiz_review
    for each row when (old.reason is distinct from new.reason)
    execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'assessment');
-- A review row added or removed with a reason (review_quiz_answer); a note alone (note_quiz_answer) moves nothing.
drop trigger if exists course_sync_cursor_quiz_review_added_gradebook on public.quiz_review;
create trigger course_sync_cursor_quiz_review_added_gradebook
    after insert on public.quiz_review
    for each row when (new.reason is not null)
    execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'assessment');
drop trigger if exists course_sync_cursor_quiz_review_gone_gradebook on public.quiz_review;
create trigger course_sync_cursor_quiz_review_gone_gradebook
    after delete on public.quiz_review
    for each row when (old.reason is not null)
    execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'assessment');

-- == 6. The last check: everything as written ==
do $final$
declare
    _md5  text;
    _bad  text[] := '{}';
    _t    text;
    _tg   record;
begin
    _md5 := md5(pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)')));
    -- FINGERPRINTS-BEGIN after
    if _md5 <> '34f907b4d3dc6f442f37e4f82267fd55' then
    -- FINGERPRINTS-END
        _bad := _bad || format('get_class_bundle has md5 %s', _md5);
    end if;
    _md5 := md5(pg_get_functiondef(to_regprocedure('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)')));
    -- FINGERPRINTS-BEGIN after-review
    if _md5 <> '387dae89b22a94ae607f54ee8d18c96c' then
    -- FINGERPRINTS-END
        _bad := _bad || format('review_quiz_answer has md5 %s', _md5);
    end if;
    _md5 := md5(pg_get_functiondef(to_regprocedure('student_submit.page(text,uuid,text)')));
    -- FINGERPRINTS-BEGIN after-page
    if _md5 <> '446c4bba14ce21ba775f453fa6b4ed34' then
    -- FINGERPRINTS-END
        _bad := _bad || format('student_submit.page has md5 %s', _md5);
    end if;
    _md5 := md5(pg_get_functiondef(to_regprocedure('public.save_quiz(uuid,jsonb,uuid)')));
    -- FINGERPRINTS-BEGIN after-save
    if _md5 <> '450b803d67b609db84966c21a7af3fe7' then
    -- FINGERPRINTS-END
        _bad := _bad || format('save_quiz has md5 %s', _md5);
    end if;
    _md5 := md5(pg_get_functiondef(to_regprocedure('public.set_quiz_question_for_everyone(uuid,text,uuid)')));
    -- FINGERPRINTS-BEGIN after-fe
    if _md5 <> 'bf5e7f9eff36a09e330e5fe3ff8fa3b8' then
    -- FINGERPRINTS-END
        _bad := _bad || format('set_quiz_question_for_everyone has md5 %s', _md5);
    end if;
    _md5 := md5(pg_get_functiondef(to_regprocedure('public._assessment_draft_guard()')));
    -- FINGERPRINTS-BEGIN after-dg
    if _md5 <> '31eca49f234aab74ef77949c0eba75b5' then
    -- FINGERPRINTS-END
        _bad := _bad || format('_assessment_draft_guard has md5 %s', _md5);
    end if;
    if not has_function_privilege('authenticated', 'public.get_class_bundle(uuid,bigint)', 'execute')
       or has_function_privilege('anon', 'public.get_class_bundle(uuid,bigint)', 'execute') then
        _bad := _bad || 'grant: get_class_bundle is not run by whom it was'::text;
    end if;
    if not has_function_privilege('authenticated', 'public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', 'execute')
       or has_function_privilege('anon', 'public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', 'execute') then
        _bad := _bad || 'grant: review_quiz_answer is not run by whom it was'::text;
    end if;
    foreach _t in array array['public.save_quiz(uuid,jsonb,uuid)', 'public.set_quiz_question_for_everyone(uuid,text,uuid)'] loop
        if not has_function_privilege('authenticated', _t, 'execute') or has_function_privilege('anon', _t, 'execute') then
            _bad := _bad || format('grant: %s is not run by whom it was', _t);
        end if;
    end loop;
    if not has_function_privilege('service_role', 'student_submit.page(text,uuid,text)', 'execute')
       or has_function_privilege('authenticated', 'student_submit.page(text,uuid,text)', 'execute')
       or has_function_privilege('anon', 'student_submit.page(text,uuid,text)', 'execute') then
        _bad := _bad || 'grant: student_submit.page is not run by whom it was'::text;
    end if;
    for _tg in
        select * from (values ('quiz_question', 'quiz_question'), ('quiz_question', 'quiz_question_gone'),
                              ('quiz_answer', 'quiz_answer'), ('quiz_review', 'quiz_review'), ('quiz_review', 'quiz_review_added'),
                              ('quiz_review', 'quiz_review_gone')) as v(tbl, name)
    loop
        if not exists (select 1 from pg_trigger
                        where tgrelid = to_regclass('public.' || _tg.tbl) and not tgisinternal and tgenabled = 'O'
                          and tgname = 'course_sync_cursor_' || _tg.name || '_gradebook'
                          and tgfoid = to_regprocedure('public._touch_course_sync_cursor_from_trigger()')) then
            _bad := _bad || format('the trigger course_sync_cursor_%s_gradebook is missing', _tg.name);
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
