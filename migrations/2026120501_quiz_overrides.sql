-- Quiz overrides: per-answer points, dropped questions, accepted answers, a note's switch (2026-12-05). NOT APPLIED.
-- Slice G1 of the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md; Colin's calls 4 and 5,
-- docs/decisions/2026-12-05-quiz-board-calls.md). The contract: migrations/local-test/quizzes-contract.md,
-- "G1, the overrides".
--
-- == What broke, and why this file ==
-- A quiz's answers are scored only by its key (shared/calc.js, quizSuggestions): a Choice right on the exact set,
-- True or False matching, a Number within the tolerance, a Text answer by the points the teacher gives
-- (mark_quiz_answer, which refuses every other kind). The board grades in the quiz's card and lets the teacher
-- overrule the key: change one student's points on any answer (or put them back to the key), count one answer
-- right, say one answer does not count for that student, give everyone full points on a question or drop it, and
-- count another answer as right for everyone who gave it. The database has nowhere to keep any of that, and a
-- note on an answer has no way to say whether the student sees it. This file gives it those places. It writes no
-- score: the app works the suggestion out (calc.js) and only Confirm or a level picked writes a grade, as now.
--
-- == What it adds ==
--   public.quiz_review            one row per (try, question) the teacher has said something about. A row may
--                                 exist where the student left the question blank (no quiz_answer row).
--     reason      null (the key decides), changed (these points for this student), answer (these points, set for
--                 everyone who gave this answer), right (counted right: the question's full points), out (does
--                 not count for this student: out of earned and possible).
--     points      with changed and answer only, 0 to the question's points.
--     note        the teacher's comment on this answer, 1 to 1000 characters.
--     note_only_me  false (For the Student, the default) or true (Only Me). A note For the Student shows under
--                 that answer on the student's page once the quiz is returned (student_submit.quiz_result).
--   public.quiz_question.for_everyone  null, full_points (everyone gets the question's points) or dropped (out
--                 of everyone's earned and possible). Not archived_at: a dropped question is still on the quiz.
--   public.quiz_key.accepted  answers that also count as right (Count As Right; Stop Counting takes one out), in
--                 the answer's own format: a list of choice ids, true or false, a number. Key data: it lives only
--                 in quiz_key, which no student function reads before the quiz is returned.
-- Four functions a teacher may run (authenticated only; the class's teacher only, through fv_owns_assessment;
-- each idempotent through p_idempotency_key, fv_idem_check and fv_idem_store; none writes a score):
--   review_quiz_answer(p_attempt_id, p_question_id, p_reason, p_points, p_idempotency_key)
--       sets the reason and points on one answer of a sent try, any kind, blank or not; p_reason null is Back to
--       the Key (the note, if any, stays).
--   note_quiz_answer(p_attempt_id, p_question_id, p_note, p_only_me, p_idempotency_key)
--       sets the note and its switch on one answer of a sent try; an empty note removes it. One comment for
--       everyone who gave an answer is this, once per student, sent by the app.
--   set_quiz_question_for_everyone(p_question_id, p_for_everyone, p_idempotency_key)
--       full_points, dropped, or null (back to the key).
--   set_quiz_accepted(p_question_id, p_answer, p_accept, p_idempotency_key)
--       Count As Right (p_accept true) or Stop Counting (false) one answer on a Choice, True or False or Number
--       question; refused on Text (not_offered). Its idempotency record holds only {"saved": true}: the key is
--       never copied into fv_idempotency, as save_quiz keeps it.
--
-- == What it changes that exists ==
-- Each patched in place behind its live md5 (migrations/baseline), one exact edit at a time:
--   fv_private.quiz_json        (list_quiz, save_quiz) each question's key also carries accepted. for_everyone
--                               comes with the question already (the question is sent whole, to_jsonb).
--   public.list_quiz_tries      each sent try also carries reviews: [{question_id, reason, points, note,
--                               note_only_me, updated_at}].
--   public.confirm_quiz         a question in a marking may also be out (earned 0): dropped, or Doesn't Count.
--                               Wider only: every marking it took before it still takes.
--   student_submit.quiz_result  under When Returned Students See Which Were Right or the Answers, each question
--                               also carries note: the For the Student note on that answer of the confirmed try
--                               (never an Only Me one), or null. With the Answers, also accepted (the key's other
--                               right answers), only for a question in the confirmed marking, as answer and why.
--                               result is the confirmed marking's, as before, so an override reaches the student
--                               only once it is confirmed and returned; out passes through. The note is read as it
--                               is now, as the key's answer is: a note written after the return shows at once.
-- Not changed: mark_quiz_answer (the released app's Text points and its note on quiz_answer.note, which no
-- screen shows and quiz_result never sends), save_quiz (it names the key's and the question's columns it writes,
-- so a save of the quiz keeps accepted and for_everyone), every other student_submit function (they name the
-- fields they send; no for_everyone or accepted reaches a student, checked by md5 and by the last check).
--
-- == What it does to existing rows ==
-- Nothing. Every question reads for_everyone null, every key accepted null, and quiz_review starts empty, so every
-- suggestion, marking and returned view is as before. Counts on live before the apply: the pre-check's count rows.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today sends none of the new calls and reads none of the new keys (it builds each
-- save from named fields), so it works as before. A browser on the old app shows a teacher none of the overrides
-- the new app makes: its results overlay suggests from the key alone. The student page's edge function rebuilds
-- every reply from named keys (quiz-routes.ts): until the version in this pull request is deployed, note and
-- accepted are left behind and a result of out reaches the student page as null (no mark). Deploying it is a
-- separate step, after this file.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns the quiz tables and
-- quiz_result; every function it relies on or patches is the one it was tested against (md5 of
-- pg_get_functiondef, public on the search path) or, on a second run, as this file leaves it; the four new
-- functions are missing or as this file makes them, and no function of those names is elsewhere; quiz_question,
-- quiz_key and quiz_review have live's columns or this file's. Its last step checks everything came out as written.
--
-- == What it does not depend on ==
-- Collation: the only text sorted is a choice answer's ids (collate "C", as save_quiz sorts the key) and the last
-- check's grantees (collate "C"); everything else is compared for equality, byte for byte. Locale and time zone:
-- no date is printed or parsed. Version: the guard stops on anything but 17. Search path: the file sets its own
-- and each function pins its own. The applying role: its ownership is checked; grants are read from proacl.
-- No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- quiz_question and quiz_key, access exclusive, held to commit, for a moment: two columns with no default and two
-- checks every row passes (the tables are small). A student's save or a teacher's read in flight is waited for up
-- to five seconds; past that the file stops with "lock timeout" and nothing is applied: run it again.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-05-quiz-overrides.md).
--   0. local-test/quiz-overrides-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/quiz-overrides-live-precheck.sql, read-only. Expected: only the count rows.
--   2. This whole file as one migration named quiz_overrides.
--   3. local-test/quiz-overrides-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/, docs/schema.generated.sql, schema.sql and types/database.d.ts in this pull request
--      are as live will be after the apply; CI's checks job compares them with live.
--   5. Then, separately, deploy student-submit from the commit (docs/migrations.md, "Edge functions").
-- Undo: local-test/quiz-overrides-undo.sql. PART 0 alone is the stop that deletes nothing (the four functions go
-- back byte for byte, the four new ones are dropped; the table, the columns and what teachers saved stay); the
-- whole file is the full removal, which refuses while any override, note or accepted answer is kept.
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
    if (select relowner from pg_class where oid = to_regclass('public.quiz_question')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.quiz_key')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.quiz_attempt')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)')) is distinct from _me then
        raise exception 'Run this as the owner of the quiz tables and student_submit.quiz_result (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new and patched functions call, and what writes or sends the columns, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7'),
            ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
            ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '1222e55ae9915bc81c6194abb8b9050e'),
            ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717'),
            ('student_submit._quiz_questions(uuid,jsonb)', '774274b707ad660b1d3f2d023edf13be'),
            ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The four patched in place: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('fv_private.quiz_json(uuid)', 'c1d41659890c23cb02d0f517cd5c037d', '1c8599062880527b4a8ad9abd4bb7b2b'),
            ('public.list_quiz_tries(uuid)', 'e929cbfe0aa1130741bd2b3af1615a2d', '78f60342e82639073b9a30eb9d9ab44e'),
            ('public.confirm_quiz(uuid,jsonb,uuid)', 'ee23f2910b1484f18a41ea76b08f0846', 'f7eb9fca29dfd3780aa1eb63d39ba25e'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', '30ae0744d9bc53043e6df40dbee5274c', '4c24cd84522f1dcf9ddb3bfa1c599806')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- The four new ones: missing, or as this file makes them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', '2ce2ba55fc43a4d312e5023b589a195b'),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a'),
            ('public.set_quiz_question_for_everyone(uuid,text,uuid)', 'c40080474dd74123ff4d3247142ab784'),
            ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% is there and is not this file''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p
                where p.proname in ('review_quiz_answer', 'note_quiz_answer', 'set_quiz_question_for_everyone', 'set_quiz_accepted')
                  and p.oid not in (select coalesce(to_regprocedure(x), 0) from unnest(array[
                      'public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)',
                      'public.set_quiz_question_for_everyone(uuid,text,uuid)', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)']) x)) then
        raise exception 'A function of one of the new names exists with other arguments or in another schema. Nothing was changed.';
    end if;
    -- The tables: live's columns, or live's and this file's (a second run).
    for _f in
        select * from (values
            ('public.quiz_question',
             'id uuid not null, assessment_id uuid not null, position integer, kind text not null, prompt text not null, choices jsonb, multiple boolean not null, points numeric not null, tag_id uuid, archived_at timestamp with time zone, created_at timestamp with time zone not null, updated_at timestamp with time zone not null',
             ', for_everyone text'),
            ('public.quiz_key', 'question_id uuid not null, answer jsonb, tolerance numeric, why text', ', accepted jsonb'),
            ('public.quiz_attempt',
             'id uuid not null, assessment_id uuid not null, enrollment_id uuid not null, try integer not null, question_order jsonb, started_at timestamp with time zone, sent_at timestamp with time zone, reopened_at timestamp with time zone, marked jsonb, marked_at timestamp with time zone, created_at timestamp with time zone not null',
             '')
        ) as v(t, cols, added)
    loop
        select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum)
          into _c from pg_attribute where attrelid = to_regclass(_f.t) and attnum > 0 and not attisdropped;
        if _c is distinct from _f.cols and _c is distinct from _f.cols || _f.added then
            raise exception '% does not have the columns this file was written against (found %). Nothing was changed.', _f.t, coalesce(_c, 'none: missing');
        end if;
    end loop;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum)
      into _c from pg_attribute where attrelid = to_regclass('public.quiz_review') and attnum > 0 and not attisdropped;
    if _c is not null and _c <> 'attempt_id uuid not null, question_id uuid not null, assessment_id uuid not null, reason text, points numeric, note text, note_only_me boolean not null, updated_at timestamp with time zone not null' then
        raise exception 'public.quiz_review is there and is not this file''s (found %). Nothing was changed.', _c;
    end if;
end
$guard$;

-- == 1. The columns ==
alter table public.quiz_question add column if not exists for_everyone text;
alter table public.quiz_key add column if not exists accepted jsonb;
do $checks$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'public.quiz_question'::regclass and conname = 'quiz_question_for_everyone_check') then
        alter table public.quiz_question add constraint quiz_question_for_everyone_check check (for_everyone in ('full_points', 'dropped'));
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.quiz_key'::regclass and conname = 'quiz_key_accepted_check') then
        alter table public.quiz_key add constraint quiz_key_accepted_check
            check (jsonb_typeof(accepted) = 'array' and jsonb_array_length(accepted) between 1 and 50);
    end if;
end
$checks$;
comment on column public.quiz_question.for_everyone is
    'For everyone (2026120501): null (the key decides), full_points (everyone gets the question''s points) or dropped (out of everyone''s earned and possible). Not archived: the question is still on the quiz. Written by set_quiz_question_for_everyone.';
comment on column public.quiz_key.accepted is
    'Answers that also count as right (Count As Right, 2026120501), in the answer''s own format: a sorted list of choice ids, true or false, or a number. Null when none. Key data: no student function reads it before the quiz is returned. Written by set_quiz_accepted.';

-- == 2. The teacher's word on one answer ==
create table if not exists public.quiz_review (
    attempt_id    uuid not null,
    question_id   uuid not null,
    assessment_id uuid not null,
    reason        text constraint quiz_review_reason_check check (reason in ('changed', 'answer', 'right', 'out')),
    points        numeric constraint quiz_review_points_check check (points >= 0 and points <= 100),
    note          text constraint quiz_review_note_check check (char_length(note) between 1 and 1000),
    note_only_me  boolean not null default false,
    updated_at    timestamptz not null default now(),
    constraint quiz_review_pkey primary key (attempt_id, question_id),
    -- Points go with changed and answer, and only with them.
    constraint quiz_review_points_reason_check check ((points is not null) = coalesce(reason in ('changed', 'answer'), false)),
    -- A row says something: a reason or a note.
    constraint quiz_review_said_check check (reason is not null or note is not null),
    constraint quiz_review_only_me_check check (note is not null or not note_only_me),
    constraint quiz_review_attempt_fkey foreign key (attempt_id, assessment_id)
        references public.quiz_attempt(id, assessment_id) on delete cascade,
    constraint quiz_review_question_fkey foreign key (question_id, assessment_id)
        references public.quiz_question(id, assessment_id) on delete cascade
);
create index if not exists quiz_review_question_idx on public.quiz_review (question_id);
alter table public.quiz_review enable row level security;
revoke all on table public.quiz_review from public, anon, authenticated, service_role;
comment on table public.quiz_review is
    'The teacher''s word on one answer of a sent try (2026120501): points with a reason, and a note For the Student or Only Me. May exist where the student left the question blank. Read and written only through the quiz functions; quiz_result sends only For the Student notes.';

-- == 3. The four new functions ==
create or replace function public.review_quiz_answer(p_attempt_id uuid, p_question_id uuid, p_reason text, p_points numeric DEFAULT NULL::numeric, p_idempotency_key uuid DEFAULT NULL::uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _cached jsonb;
    _t      record;
    _q      record;
    _r      quiz_review%rowtype;
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'review_quiz_answer');
    if _cached is not null then
        return _cached;
    end if;
    select t.assessment_id, t.sent_at into _t from quiz_attempt t join enrollment e on e.id = t.enrollment_id
     where t.id = p_attempt_id and e.withdrawn_at is null;
    if not found or not fv_owns_assessment(_t.assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- The quiz writers' order: the piece, then the quiz, then rows.
    perform 1 from assessment where id = _t.assessment_id for key share;
    perform 1 from quiz where assessment_id = _t.assessment_id for key share;
    select x.points into _q from quiz_question x where x.id = p_question_id and x.assessment_id = _t.assessment_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if _t.sent_at is null then
        raise exception 'not_sent' using errcode = '22023', detail = 'This try has not been sent.';
    end if;
    if p_reason is not null and p_reason not in ('changed', 'answer', 'right', 'out') then
        raise exception 'bad_reason' using errcode = '22023', detail = 'The reason is changed, answer, right or out, or none for Back to the Key.';
    end if;
    if p_reason in ('changed', 'answer') then
        if p_points is null or p_points < 0 or p_points > _q.points then
            raise exception 'bad_points' using errcode = '22023', detail = format('Points are 0 to %s on this question.', _q.points);
        end if;
    elsif p_points is not null then
        raise exception 'bad_points' using errcode = '22023', detail = 'Points go only with changed or answer.';
    end if;
    if p_reason is null then
        -- Back to the Key: the row goes unless it holds a note, which stays.
        delete from quiz_review where attempt_id = p_attempt_id and question_id = p_question_id and note is null;
        update quiz_review set reason = null, points = null, updated_at = now()
         where attempt_id = p_attempt_id and question_id = p_question_id
        returning * into _r;
    else
        insert into quiz_review (attempt_id, question_id, assessment_id, reason, points)
        values (p_attempt_id, p_question_id, _t.assessment_id, p_reason, p_points)
        on conflict (attempt_id, question_id) do update set reason = excluded.reason, points = excluded.points, updated_at = now()
        returning * into _r;
    end if;
    _out := jsonb_build_object('review', case when _r.attempt_id is null then null else jsonb_build_object(
                'attempt_id', _r.attempt_id, 'question_id', _r.question_id, 'reason', _r.reason, 'points', _r.points,
                'note', _r.note, 'note_only_me', _r.note_only_me, 'updated_at', _r.updated_at) end);
    perform fv_idem_store(p_idempotency_key, 'review_quiz_answer', _out);
    return _out;
end;
$function$;

create or replace function public.note_quiz_answer(p_attempt_id uuid, p_question_id uuid, p_note text, p_only_me boolean DEFAULT false, p_idempotency_key uuid DEFAULT NULL::uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _cached jsonb;
    _t      record;
    _r      quiz_review%rowtype;
    -- White space at either end trimmed (ASCII's, the same under every collation), as mark_quiz_answer trims a note.
    _note   text := nullif(regexp_replace(p_note collate "C", '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'note_quiz_answer');
    if _cached is not null then
        return _cached;
    end if;
    select t.assessment_id, t.sent_at into _t from quiz_attempt t join enrollment e on e.id = t.enrollment_id
     where t.id = p_attempt_id and e.withdrawn_at is null;
    if not found or not fv_owns_assessment(_t.assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    perform 1 from assessment where id = _t.assessment_id for key share;
    perform 1 from quiz where assessment_id = _t.assessment_id for key share;
    perform 1 from quiz_question x where x.id = p_question_id and x.assessment_id = _t.assessment_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if _t.sent_at is null then
        raise exception 'not_sent' using errcode = '22023', detail = 'This try has not been sent.';
    end if;
    if p_only_me is null then
        raise exception 'bad_note' using errcode = '22023', detail = 'Only Me is true or false.';
    end if;
    if char_length(_note) > 1000 then
        raise exception 'bad_note' using errcode = '22023', detail = 'A note is 1000 characters at most.';
    end if;
    if _note is null then
        -- No note: the row goes unless it holds a reason, which stays.
        delete from quiz_review where attempt_id = p_attempt_id and question_id = p_question_id and reason is null;
        update quiz_review set note = null, note_only_me = false, updated_at = now()
         where attempt_id = p_attempt_id and question_id = p_question_id
        returning * into _r;
    else
        insert into quiz_review (attempt_id, question_id, assessment_id, note, note_only_me)
        values (p_attempt_id, p_question_id, _t.assessment_id, _note, p_only_me)
        on conflict (attempt_id, question_id) do update set note = excluded.note, note_only_me = excluded.note_only_me, updated_at = now()
        returning * into _r;
    end if;
    _out := jsonb_build_object('review', case when _r.attempt_id is null then null else jsonb_build_object(
                'attempt_id', _r.attempt_id, 'question_id', _r.question_id, 'reason', _r.reason, 'points', _r.points,
                'note', _r.note, 'note_only_me', _r.note_only_me, 'updated_at', _r.updated_at) end);
    perform fv_idem_store(p_idempotency_key, 'note_quiz_answer', _out);
    return _out;
end;
$function$;

create or replace function public.set_quiz_question_for_everyone(p_question_id uuid, p_for_everyone text, p_idempotency_key uuid DEFAULT NULL::uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _cached jsonb;
    _a      uuid;
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_quiz_question_for_everyone');
    if _cached is not null then
        return _cached;
    end if;
    select x.assessment_id into _a from quiz_question x where x.id = p_question_id;
    if not found or not fv_owns_assessment(_a) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- The quiz writers' order: a save of the quiz (save_quiz holds its row for update) is waited for.
    perform 1 from assessment where id = _a for key share;
    perform 1 from quiz where assessment_id = _a for key share;
    if p_for_everyone is not null and p_for_everyone not in ('full_points', 'dropped') then
        raise exception 'bad_value' using errcode = '22023', detail = 'For everyone is full_points or dropped, or none for Back to the Key.';
    end if;
    update quiz_question set for_everyone = p_for_everyone where id = p_question_id;
    _out := jsonb_build_object('question', jsonb_build_object('id', p_question_id, 'for_everyone', p_for_everyone));
    perform fv_idem_store(p_idempotency_key, 'set_quiz_question_for_everyone', _out);
    return _out;
end;
$function$;

create or replace function public.set_quiz_accepted(p_question_id uuid, p_answer jsonb, p_accept boolean, p_idempotency_key uuid DEFAULT NULL::uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _cached jsonb;
    _q      record;
    _have   jsonb;
    _ans    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_quiz_accepted');
    select x.assessment_id, x.kind, x.multiple, x.choices into _q from quiz_question x where x.id = p_question_id;
    if not found or not fv_owns_assessment(_q.assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- The stored reply holds no answer: the same key again answers the list as it is now (the key is never copied
    -- into fv_idempotency, as save_quiz keeps it).
    if _cached is not null then
        return jsonb_build_object('question_id', p_question_id,
                                  'accepted', (select k.accepted from quiz_key k where k.question_id = p_question_id));
    end if;
    perform 1 from assessment where id = _q.assessment_id for key share;
    perform 1 from quiz where assessment_id = _q.assessment_id for key share;
    select k.accepted into _have from quiz_key k where k.question_id = p_question_id for update;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if _q.kind = 'text' then
        raise exception 'not_offered' using errcode = '22023', detail = 'A text answer is given points by hand.';
    end if;
    if p_accept is null then
        raise exception 'bad_answer' using errcode = '22023', detail = 'Accept is true (Count As Right) or false (Stop Counting).';
    end if;
    -- The answer in its own format, as the key keeps one.
    if _q.kind = 'choice' then
        if jsonb_typeof(p_answer) is distinct from 'array' or jsonb_array_length(p_answer) = 0
           or (not _q.multiple and jsonb_array_length(p_answer) <> 1)
           or exists (select 1 from jsonb_array_elements(p_answer) r
                       where jsonb_typeof(r) <> 'string' or not exists (select 1 from jsonb_array_elements(_q.choices) c where c->>'id' = r #>> '{}'))
           or (select count(distinct r) from jsonb_array_elements(p_answer) r) <> jsonb_array_length(p_answer) then
            raise exception 'bad_answer' using errcode = '22023', detail = 'A choice answer is its choices'' ids (one, unless the question takes several).';
        end if;
        select jsonb_agg(r order by (r #>> '{}') collate "C") into _ans from jsonb_array_elements(p_answer) r;
    elsif _q.kind = 'true_false' then
        if jsonb_typeof(p_answer) is distinct from 'boolean' then
            raise exception 'bad_answer' using errcode = '22023', detail = 'A true or false answer is true or false.';
        end if;
        _ans := p_answer;
    else
        if jsonb_typeof(p_answer) is distinct from 'number' or abs((p_answer #>> '{}')::numeric) > 1e12 then
            raise exception 'bad_answer' using errcode = '22023', detail = 'A number answer is a number, -10^12 to 10^12.';
        end if;
        _ans := p_answer;
    end if;
    if p_accept then
        if not exists (select 1 from jsonb_array_elements(coalesce(_have, '[]'::jsonb)) e where e = _ans) then
            if jsonb_array_length(coalesce(_have, '[]'::jsonb)) >= 50 then
                raise exception 'too_many' using errcode = '22023', detail = 'A question has 50 other right answers at most.';
            end if;
            _have := coalesce(_have, '[]'::jsonb) || jsonb_build_array(_ans);
        end if;
    else
        select jsonb_agg(e order by o) into _have from jsonb_array_elements(coalesce(_have, '[]'::jsonb)) with ordinality x(e, o) where e <> _ans;
    end if;
    update quiz_key set accepted = _have where question_id = p_question_id;
    perform fv_idem_store(p_idempotency_key, 'set_quiz_accepted', '{"saved": true}'::jsonb);
    return jsonb_build_object('question_id', p_question_id, 'accepted', _have);
end;
$function$;

revoke all on function public.review_quiz_answer(uuid, uuid, text, numeric, uuid), public.note_quiz_answer(uuid, uuid, text, boolean, uuid),
    public.set_quiz_question_for_everyone(uuid, text, uuid), public.set_quiz_accepted(uuid, jsonb, boolean, uuid) from public, anon, service_role;
grant execute on function public.review_quiz_answer(uuid, uuid, text, numeric, uuid), public.note_quiz_answer(uuid, uuid, text, boolean, uuid),
    public.set_quiz_question_for_everyone(uuid, text, uuid), public.set_quiz_accepted(uuid, jsonb, boolean, uuid) to authenticated;

-- == 4. The four patched in place ==
-- One exact edit at a time to each live definition. Each must match the number of times written, or the migration
-- stops and nothing is changed. An edit already as this file leaves it is skipped (a second run). create or
-- replace keeps each function's owner and grants.
do $migration$
declare
  _edits text[][] := array[
    -- function, text to find, replacement, times it must be found
    array['fv_private.quiz_json(uuid)',
          $a$'key', jsonb_build_object('answer', k.answer, 'tolerance', k.tolerance, 'why', k.why)) as j$a$,
          $a$'key', jsonb_build_object('answer', k.answer, 'tolerance', k.tolerance, 'why', k.why, 'accepted', k.accepted)) as j$a$, '1'],
    array['public.list_quiz_tries(uuid)',
          $a$                                        from quiz_answer a where a.attempt_id = t.id), '[]'::jsonb))
                              order by t.try)$a$,
          $a$                                        from quiz_answer a where a.attempt_id = t.id), '[]'::jsonb),
                                  -- 2026120501: the teacher's word on each answer (quiz_review).
                                  'reviews', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', v.question_id, 'reason', v.reason, 'points', v.points,
                                                                          'note', v.note, 'note_only_me', v.note_only_me,
                                                                          'updated_at', v.updated_at) order by v.question_id)
                                        from quiz_review v where v.attempt_id = t.id), '[]'::jsonb))
                              order by t.try)$a$, '1'],
    array['public.confirm_quiz(uuid,jsonb,uuid)',
          $a$                                              or v->>'result' not in ('right', 'partly', 'wrong', 'waiting') then true
                                         else (v->>'earned')::numeric not between 0 and 100 end) then$a$,
          $a$                                              or v->>'result' not in ('right', 'partly', 'wrong', 'waiting', 'out') then true
                                         -- 2026120501: out, a question that does not count for this student, earns 0.
                                         when v->>'result' = 'out' then (v->>'earned')::numeric <> 0
                                         else (v->>'earned')::numeric not between 0 and 100 end) then$a$, '1'],
    array['public.confirm_quiz(uuid,jsonb,uuid)',
          $a$and result (right, partly, wrong or waiting).';$a$,
          $a$and result (right, partly, wrong or waiting, or out with earned 0).';$a$, '1'],
    array['student_submit.quiz_result(text,uuid,uuid,text)',
          $a$                                 'result', m.result)
                          || case when _z.shows = 'answers' then jsonb_build_object('answer', k.answer, 'why', k.why)
                                  else '{}'::jsonb end$a$,
          $a$                                 'result', m.result)
                          -- 2026120501: the teacher's note on this answer, For the Student only (never Only Me).
                          || jsonb_build_object('note', (select v.note from quiz_review v
                                                          where v.attempt_id = _t.id and v.question_id = (q.e->>'id')::uuid
                                                            and not v.note_only_me))
                          || case when _z.shows = 'answers' then jsonb_build_object('answer', k.answer, 'why', k.why)
                                                                 || jsonb_build_object('accepted', k.accepted)
                                  else '{}'::jsonb end$a$, '1']
  ];
  _def text;
  _hits int;
  _have int;
  i int;
  _fn text;
begin
  for i in 1 .. array_length(_edits, 1) loop
    _fn := _edits[i][1];
    _def := pg_get_functiondef(_fn::regprocedure);
    -- How many times the replacement is already there, and the text to find.
    _have := (length(_def) - length(replace(_def, _edits[i][3], ''))) / length(_edits[i][3]);
    if _have = _edits[i][4]::int then
      continue;   -- already as this file leaves it (a second run)
    end if;
    if _have <> 0 then
      raise exception '% has % copies of "%", expected 0 or %. Nothing was changed.', _fn, _have, _edits[i][3], _edits[i][4];
    end if;
    _hits := (length(_def) - length(replace(_def, _edits[i][2], ''))) / length(_edits[i][2]);
    if _hits <> _edits[i][4]::int then
      raise exception '% has % matches for "%", expected %. Nothing was changed.', _fn, _hits, _edits[i][2], _edits[i][4];
    end if;
    execute replace(_def, _edits[i][2], _edits[i][3]);
  end loop;
end
$migration$;

-- == 5. Everything is as the header says ==
-- Grants are read from proacl itself, so default privileges show here.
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
            ('fv_private.quiz_json(uuid)', '1c8599062880527b4a8ad9abd4bb7b2b'),
            ('public.list_quiz_tries(uuid)', '78f60342e82639073b9a30eb9d9ab44e'),
            ('public.confirm_quiz(uuid,jsonb,uuid)', 'f7eb9fca29dfd3780aa1eb63d39ba25e'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', '4c24cd84522f1dcf9ddb3bfa1c599806'),
            ('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', '2ce2ba55fc43a4d312e5023b589a195b'),
            ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a'),
            ('public.set_quiz_question_for_everyone(uuid,text,uuid)', 'c40080474dd74123ff4d3247142ab784'),
            ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
    end loop;
    -- The new four: a teacher only.
    for _f in select unnest(array['public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)',
                                  'public.set_quiz_question_for_everyone(uuid,text,uuid)', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)']) as fn loop
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated' then
            _bad := _bad || format('grant: %s may be run by %s, not authenticated', _f.fn, coalesce(_got, 'its owner only'));
        end if;
    end loop;
    -- The patched four keep who may run them.
    if not has_function_privilege('authenticated', 'public.list_quiz_tries(uuid)', 'execute')
       or not has_function_privilege('authenticated', 'public.confirm_quiz(uuid,jsonb,uuid)', 'execute')
       or has_function_privilege('anon', 'public.list_quiz_tries(uuid)', 'execute')
       or has_function_privilege('anon', 'public.confirm_quiz(uuid,jsonb,uuid)', 'execute')
       or not has_function_privilege('service_role', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
       or has_function_privilege('anon', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
       or has_function_privilege('authenticated', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
       or has_function_privilege('anon', 'fv_private.quiz_json(uuid)', 'execute')
       or has_function_privilege('authenticated', 'fv_private.quiz_json(uuid)', 'execute') then
        _bad := _bad || 'grant: a patched function is not run by whom it was'::text;
    end if;
    -- The table: row security on, no policy, no client role may touch it.
    if not coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.quiz_review')), false)
       or exists (select 1 from pg_policy where polrelid = to_regclass('public.quiz_review'))
       or has_table_privilege('anon', 'public.quiz_review', 'select, insert, update, delete')
       or has_table_privilege('authenticated', 'public.quiz_review', 'select, insert, update, delete')
       or has_table_privilege('service_role', 'public.quiz_review', 'select, insert, update, delete') then
        _bad := _bad || 'public.quiz_review: row security off, a policy, or a client role may touch it'::text;
    end if;
    if (select count(*) from pg_constraint where conrelid = to_regclass('public.quiz_review')) <> 9
       or not exists (select 1 from pg_constraint where conrelid = 'public.quiz_question'::regclass and conname = 'quiz_question_for_everyone_check')
       or not exists (select 1 from pg_constraint where conrelid = 'public.quiz_key'::regclass and conname = 'quiz_key_accepted_check') then
        _bad := _bad || 'a constraint is missing'::text;
    end if;
    -- The key and the notes: no student_submit function but quiz_result names quiz_key or quiz_review.
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'student_submit' and p.proname <> 'quiz_result' and p.prokind in ('f', 'p')
                  and (strpos(pg_get_functiondef(p.oid), 'quiz_key') > 0 or strpos(pg_get_functiondef(p.oid), 'quiz_review') > 0)) then
        _bad := _bad || 'a student_submit function other than quiz_result names quiz_key or quiz_review'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new functions at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
