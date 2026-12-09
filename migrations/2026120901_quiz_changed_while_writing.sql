-- A question the teacher changes while students are writing: a real change only, and the student checks their answer
-- again (2026-12-09). NOT APPLIED when this was written. After 2026120805 (quiz_types_finish), applied on live. The
-- last piece of Stage 3 of the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md; artboard PhoneChanged);
-- the rules: docs/decisions/2026-12-09-quiz-changed-while-writing.md. Rehearsal:
-- local-test/sections/2026-12-09-quiz-changed-while-writing.md.
--
-- THIS FILE CHANGES NO GRADE AND NO STORED VALUE. It adds four columns (every existing question reads version 1, every
-- existing answer none, read as 1, every try no list), seven small functions and four triggers, replaces the
-- student's quiz_save with one that takes one more argument (a six-argument call still runs it), and patches three
-- functions with exact edits, all behind live's md5s.
--
-- == What broke, and why this file ==
-- save_quiz writes every question of a quiz on every save (updated_at = now() on each), so nothing on the server can
-- tell which question a teacher really changed. A teacher who fixes a question while students are writing it (a typo
-- in the prompt, a choice reworded) leaves the students who already answered it with an answer to the old wording,
-- and nothing tells them, or the teacher grading it later.
--
-- == What it adds ==
--   quiz_question.version  integer, 1 to start, moved by one each time what the student sees of the question really
--                          changes: its kind, prompt, Several Right, the text of a choice, its body (a unit, Fractions,
--                          a sentence's blanks, a Word Bank, the items to match, Long Answer, a picture), the passage it
--                          sits under or that passage's title or text, or Unit Required (which hides the unit). Not its
--                          points, competency, position or key: the student is shown none of them while writing, and a
--                          notice for a key change alone would tell them the key changed. A choice, match or item moved
--                          in the list is not a change either (the student's try keeps its own order; an Ordering
--                          question's list is its key).
--   quiz_answer.version    integer, the question's version this answer was given to, as the student's page says it
--                          showed it (quiz_save's new p_version). Null on every answer saved before this file, read as 1.
--   quiz_attempt.versions_shown  jsonb, each question's version when this open try was first shown it, by id (kept
--                          by quiz, once a question). quiz_save takes a version from the page only from that one to
--                          the question's own, so a student cannot name a change their try never met.
--   quiz_attempt.changed_at_send  jsonb, the questions this try had answered before their latest change at the moment
--                          it was sent (quiz_try_changed then), a list of ids; null on every try sent before this file.
--                          So the teacher's card names only answers given before a change made while the try was open,
--                          never a change made after it was sent.
--   fv_private.quiz_question_seen()   trigger function, BEFORE UPDATE OF kind, prompt, choices, multiple, body,
--                          passage_id on quiz_question, only when one of them changed in value: version + 1 when what
--                          the student is shown changed, compared through the two below.
--   fv_private.quiz_shown_body(question, kind, body)  the body as the student is shown it: the one rule
--                          _quiz_questions sends it by (a unit Unit Required hides is not sent), which now calls it.
--   fv_private.quiz_seen(kind, shown body, choices)  that body and the choices written one way: Long Answer on as the
--                          default (no long), a Word Bank, items to match and choices as sets, sorted collate "C". So a
--                          hidden unit's change, a list put in another order or Long Answer written another way moves
--                          nothing.
--   fv_private.quiz_key_unit_seen()   trigger function, AFTER UPDATE OF rules on quiz_key, only when Unit Required
--                          turned on or off: its question's version + 1.
--   fv_private.quiz_passage_seen()    trigger function, AFTER UPDATE OF title, text on quiz_passage, only when one of
--                          them changed in value: version + 1 on each question under it.
--   fv_private.quiz_try_changed(attempt)  the questions this try answered before their latest change: a JSON list of
--                          ids, in id order. An answer saved again to the version shown leaves it (the student page's
--                          Keep My Answer saves the same answer again, to the version shown).
--   fv_private.quiz_try_sent()  trigger function, BEFORE UPDATE OF sent_at on quiz_attempt, only when a try is sent
--                          (sent_at from null to a time): keeps quiz_try_changed on the try as changed_at_send.
-- None of the five may be run by a visitor, a teacher or the service role (revoked by name). The three question
-- triggers write only quiz_question.version, which no other trigger watches; the try's trigger writes only the try's
-- own changed_at_send, on the row quiz_send is already writing.
--
-- == What it changes that exists ==
--   student_submit.quiz_save  replaced by quiz_save(..., p_ip_hash text, p_version integer default null), behind the
--                          old one's md5; the six-argument one is dropped. Every check, refusal, lock and write is as
--                          before, and the answer also keeps its version: the one the page names when it is from the
--                          version this try was first shown (versions_shown) to the question's own, else the
--                          question's own (a page from before this file sends none). It answers
--                          also the question's version and the try's changed list, so a page shown an older version
--                          draws the question again. THE SIX-ARGUMENT CALL KEEPS WORKING: the edge function deployed
--                          today calls quiz_save with six arguments, and that call runs this one (p_version defaults
--                          to null, so the answer keeps the question's own version), so no student's save breaks between
--                          the apply and the edge function's deploy (proved: local-test quiz_changed.py, student and
--                          undo). The new edge function sends seven, and falls back to six if the database has no
--                          seven-argument quiz_save (deployed before this file, or after its undo).
--   student_submit.quiz    two exact edits: its answer also carries versions (each question's version, by id) and
--                          changed (quiz_try_changed of the open try; none on a sent one); and an open try keeps the
--                          version of each question it is shown for the first time (versions_shown), written only for
--                          a question it was not shown before, under the student's own quiz lock it already holds.
--   student_submit._quiz_questions  one exact edit: the body through quiz_shown_body, the same rule as before, so the
--                          version and what the student is sent are one rule. What it sends is unchanged.
--   public.list_quiz_tries one exact edit: each answer of a sent try also carries before_change, true when its question
--                          is in the try's changed_at_send: answered before a change made while the try was still open.
-- Owners and grants stay (create or replace) for the three patched; the new quiz_save is granted as the old one was:
-- the service role, and fv_student_submit where that role exists. The student-submit edge function in the same pull
-- request sends version and passes versions, changed and version on.
--
-- == What it does not change ==
-- No grade: shared/calc.js marks every answer as before, whatever its version; nothing here reads a version to mark,
-- confirm, return or count. No stored value: an existing answer keeps its answer, points, level and note; adding the
-- columns writes no row (a constant default is stored once in the catalog; a try's changed_at_send starts null). No
-- answer is ever cleared or reset by a change: the student's answer stays, and they are asked to check it. save_quiz, set_quiz_accepted and every quiz
-- writer are not touched; save_quiz still writes every question, and only a real change moves a version.
--
-- == What applying it accepts ==
-- A teacher's change to what students see of a question, while a student's try is open, shows that student "Changed"
-- and "Your teacher changed this question. Check your answer." on it once their page learns of it (at their next
-- save, or when they open the quiz again), until they answer it again or press Keep My Answer; the teacher's card
-- shows "Answered Before the Change" on a sent answer given before a change made while that try was open. On live, read only, 2026-12-09 (after 2026120805): the three
-- functions and the ten relied on at the file's md5s; 36 questions and 0 open tries with an answer (each answer reads
-- version 1, so nothing shows until a teacher changes a question after the apply).
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns the three functions it
-- replaces or patches; each is the one live has (or, on a second run, as this file leaves it); quiz_save is one
-- function; each edit's text is found exactly once; the new columns, triggers and functions are absent or as this
-- file leaves them. Its last step checks everything came out as written and who may run what.
--
-- == What it does not depend on ==
-- Collation: the only sort is of ids, collate "C". Locale, time zone and search path: every name in the new functions
-- is written with its schema, and each sets its own search_path; the patched ones keep theirs. The applying role: its
-- ownership is checked. Version: the guard stops on anything but 17. No backslash and no non-ASCII character is in
-- the file.
--
-- == Locks ==
-- The file takes quiz_passage, quiz_attempt, quiz_question, quiz_key and quiz_answer in that order, the order save_quiz
-- (passage, question, key, answer) and the student's quiz_save and quiz_send (try, question, answer) meet them, access exclusive for a moment (5 s at most, then it stops with nothing changed). The
-- triggers take no lock of their own beyond the rows they write: each runs inside save_quiz, which holds the quiz's
-- row and the class's lock before any question, passage or key (2026120507), so the order every quiz writer takes,
-- piece, quiz, class lock, then rows, is kept; none takes the class's lock. The student's quiz_save keeps its order:
-- the quiz for key share, then the student's own quiz lock, then the answer.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C.
--   0. local-test/quiz-changed-live-precheck.sql, read-only. Expected: only the count rows.
--   1. This whole file as one migration named quiz_changed_while_writing.
--   2. local-test/quiz-changed-live-postcheck.sql. Every row ok.
--   3. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
--   4. Deploy student-submit from this pull request. Not before step 1: the new edge function calls quiz_save with
--      seven arguments, which only this file makes.
-- Undo: local-test/quiz-changed-undo.sql (takes the edge function's seventh argument away: deploy the edge function
-- from before this pull request first).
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
    if exists (select 1 from pg_proc p
                where p.oid in (to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'),
                                to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)'),
                                to_regprocedure('student_submit.quiz(text,uuid,uuid,text,boolean)'),
                                to_regprocedure('public.list_quiz_tries(uuid)'),
                                to_regprocedure('student_submit._quiz_questions(uuid,jsonb)'))
                  and p.proowner is distinct from _me) then
        raise exception 'Run this as the owner of quiz_save, quiz, _quiz_questions and list_quiz_tries (% is not). Nothing was changed.', current_user;
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'a4df6f6d689772ffa0a2e3e111aa7957', 'absent'),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '606955fa0f0010656eabbd8eb187c4c6', 'f45a35d6dd85b1b1c0261b377665365a'),
            ('public.list_quiz_tries(uuid)', '39e2c292575b577a47640efe4414a681', 'cbd3dd99631ef1edce26b9b70dbfc51d'),
            ('student_submit._quiz_questions(uuid,jsonb)', 'ecd2deb4726f41d8c61b8587f1e221fc', 'd6d95110d58e1bdabee736d4bb9e5457')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'student_submit' and p.proname = 'quiz_save') <> 1 then
        raise exception 'student_submit.quiz_save is not one function. Nothing was changed.';
    end if;
    -- On a second run the new quiz_save is there and the old one is not; on a first, the other way round.
    if (to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)') is null)
       <> (to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)') is not null) then
        raise exception 'quiz_save is neither live''s nor this file''s. Nothing was changed.';
    end if;
    if exists (select 1 from pg_attribute a
                where a.attrelid in ('public.quiz_question'::regclass, 'public.quiz_answer'::regclass)
                  and a.attname = 'version' and not a.attisdropped
                  and (format_type(a.atttypid, a.atttypmod) <> 'integer'
                       or a.attnotnull <> (a.attrelid = 'public.quiz_question'::regclass))) then
        raise exception 'A version column is there already, but not as this file makes it. Nothing was changed.';
    end if;
    if exists (select 1 from pg_attribute a
                where a.attrelid = 'public.quiz_attempt'::regclass and a.attname in ('changed_at_send', 'versions_shown') and not a.attisdropped
                  and (format_type(a.atttypid, a.atttypmod) <> 'jsonb' or a.attnotnull)) then
        raise exception 'quiz_attempt.changed_at_send or versions_shown is there already, but not as this file makes it. Nothing was changed.';
    end if;
    if exists (select 1 from pg_trigger t
                where t.tgname in ('quiz_question_seen', 'quiz_key_unit_seen', 'quiz_passage_seen', 'quiz_attempt_sent')
                  and t.tgrelid not in ('public.quiz_question'::regclass, 'public.quiz_key'::regclass, 'public.quiz_passage'::regclass,
                                        'public.quiz_attempt'::regclass)) then
        raise exception 'A trigger of this file''s name is on another table. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The tables, in the order the quiz writers meet them ==
lock table public.quiz_passage, public.quiz_attempt, public.quiz_question, public.quiz_key, public.quiz_answer in access exclusive mode;

alter table public.quiz_question add column if not exists version integer not null default 1;
alter table public.quiz_answer add column if not exists version integer;
alter table public.quiz_attempt add column if not exists changed_at_send jsonb;
alter table public.quiz_attempt add column if not exists versions_shown jsonb;
do $cols$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'public.quiz_attempt'::regclass and conname = 'quiz_attempt_changed_at_send_check') then
        alter table public.quiz_attempt add constraint quiz_attempt_changed_at_send_check check (jsonb_typeof(changed_at_send) = 'array');
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.quiz_attempt'::regclass and conname = 'quiz_attempt_versions_shown_check') then
        alter table public.quiz_attempt add constraint quiz_attempt_versions_shown_check check (jsonb_typeof(versions_shown) = 'object');
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.quiz_question'::regclass and conname = 'quiz_question_version_check') then
        alter table public.quiz_question add constraint quiz_question_version_check check (version >= 1);
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.quiz_answer'::regclass and conname = 'quiz_answer_version_check') then
        alter table public.quiz_answer add constraint quiz_answer_version_check check (version >= 1);
    end if;
end
$cols$;
comment on column public.quiz_question.version is
    'What the student sees of this question, counted (2026120901): moved by one on each real change to its kind, prompt, Several Right, a choice''s text, its body, its passage or Unit Required; never by save_quiz alone.';
comment on column public.quiz_answer.version is
    'The question''s version this answer was given to, as the student''s page showed it (2026120901). Null: saved before then, read as 1.';
comment on column public.quiz_attempt.versions_shown is
    'Each question''s version when this open try was first shown it (2026120901), by id: quiz_save takes a version from the page only from that one to the question''s own.';
comment on column public.quiz_attempt.changed_at_send is
    'The questions this try had answered before their latest change when it was sent (2026120901): ids. Null: sent before then.';

-- == 3. The new functions ==
create or replace function fv_private.quiz_shown_body(p_question_id uuid, p_kind text, p_body jsonb) returns jsonb
    language sql
    stable
    set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- 2026120901: a question's body as the student is shown it, the one rule student_submit._quiz_questions sends it by
    -- (now through this): with Unit Required (2026120805) the unit is the student's to type, so not sent, and
    -- unit_hidden says so. Nothing of the key comes out but that yes or no.
    select case when p_kind = 'number' and p_body ? 'unit' and fv_private.quiz_unit_hidden(p_question_id)
                then (p_body - 'unit') || jsonb_build_object('unit_hidden', true)
                else p_body end;
$function$;

create or replace function fv_private.quiz_seen(p_kind text, p_shown jsonb, p_choices jsonb) returns jsonb
    language sql
    immutable
    set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- 2026120901: what the student sees of a question's body and choices, written one way so that two saves that show
    -- the same thing compare equal: the body as shown (quiz_shown_body), Long Answer on written as the default it is
    -- (no long), a Word Bank, the items to match and the choices as sets (a place in those lists is not what the
    -- student reads: each try keeps its own order, a bank is a set of words, and an Ordering question's list is its
    -- key), an empty body as none. Sorted by text collate "C" or by id: no collation or locale reaches it.
    with b as (select case when p_kind = 'text' and p_shown->'long' = 'true'::jsonb then p_shown - 'long' else p_shown end as v)
    select jsonb_build_object(
        'body', nullif((select b.v - 'bank' - 'items'
                            || case when jsonb_typeof(b.v->'bank') = 'array'
                                    then jsonb_build_object('bank', (select jsonb_agg(e order by e #>> '{}' collate "C")
                                                                       from jsonb_array_elements(b.v->'bank') e)) else '{}'::jsonb end
                            || case when jsonb_typeof(b.v->'items') = 'array'
                                    then jsonb_build_object('items', (select jsonb_agg(e order by e->>'id' collate "C")
                                                                        from jsonb_array_elements(b.v->'items') e)) else '{}'::jsonb end
                          from b), '{}'::jsonb),
        'choices', (select jsonb_agg(e order by e->>'id' collate "C")
                      from jsonb_array_elements(case when jsonb_typeof(p_choices) = 'array' then p_choices end) e));
$function$;

create or replace function fv_private.quiz_question_seen() returns trigger
    language plpgsql
    set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- 2026120901: what the student sees of a question changed, so its version moves: its kind, words, Several Right,
-- passage, and its body and choices as the student is shown them (quiz_seen of quiz_shown_body, the rule
-- _quiz_questions sends by), so a unit Unit Required hides, a list put in another order or Long Answer written another
-- way moves nothing. Points, competency, position and the key are not here: the student sees none of them while
-- writing. Unit Required is read as the key stands (save_quiz writes a key after its question; its own change moves
-- the version through quiz_key_unit_seen).
begin
    if new.kind is distinct from old.kind or new.prompt is distinct from old.prompt
       or new.multiple is distinct from old.multiple or new.passage_id is distinct from old.passage_id
       or fv_private.quiz_seen(new.kind, fv_private.quiz_shown_body(new.id, new.kind, new.body), new.choices)
          is distinct from fv_private.quiz_seen(old.kind, fv_private.quiz_shown_body(old.id, old.kind, old.body), old.choices) then
        new.version := old.version + 1;
    end if;
    return new;
end;
$function$;

create or replace function fv_private.quiz_key_unit_seen() returns trigger
    language plpgsql
    set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- 2026120901: Unit Required turned on or off hides or shows the unit beside the box (2026120805), so the question's
-- version moves. Its row is already held by save_quiz, which writes the question just before its key.
begin
    update public.quiz_question set version = version + 1 where id = new.question_id;
    return null;
end;
$function$;

create or replace function fv_private.quiz_passage_seen() returns trigger
    language plpgsql
    set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- 2026120901: a passage's title or text changed, so each question under it moves its version. save_quiz writes the
-- passages after the quiz's row and the class's lock and before the questions, so this takes nothing out of order.
begin
    update public.quiz_question set version = version + 1
     where passage_id = new.id and assessment_id = new.assessment_id and archived_at is null;
    return null;
end;
$function$;

create or replace function fv_private.quiz_try_changed(p_attempt_id uuid) returns jsonb
    language sql
    stable
    set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- 2026120901: the questions this try answered before their latest change (an answer from before then reads as
    -- version 1), in id order. Only questions still on the quiz.
    select coalesce(jsonb_agg(to_jsonb(a.question_id::text) order by a.question_id::text collate "C"), '[]'::jsonb)
      from public.quiz_answer a
      join public.quiz_question x on x.id = a.question_id and x.archived_at is null
     where a.attempt_id = p_attempt_id and coalesce(a.version, 1) < x.version;
$function$;

create or replace function fv_private.quiz_try_sent() returns trigger
    language plpgsql
    set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- 2026120901: a try being sent keeps which of its answers were given before their question's latest change, so the
-- teacher's card names only a change made while the try was open (a change after it was sent is not this student's).
begin
    new.changed_at_send := fv_private.quiz_try_changed(new.id);
    return new;
end;
$function$;

revoke all on function fv_private.quiz_try_sent() from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_shown_body(uuid, text, jsonb) from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_seen(text, jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_question_seen() from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_key_unit_seen() from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_passage_seen() from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_try_changed(uuid) from public, anon, authenticated, service_role;

-- == 4. The triggers, each only on a real change ==
drop trigger if exists quiz_question_seen on public.quiz_question;
create trigger quiz_question_seen before update of kind, prompt, choices, multiple, body, passage_id on public.quiz_question
    for each row
    when (old.kind is distinct from new.kind or old.prompt is distinct from new.prompt or old.choices is distinct from new.choices
          or old.multiple is distinct from new.multiple or old.body is distinct from new.body or old.passage_id is distinct from new.passage_id)
    execute function fv_private.quiz_question_seen();
drop trigger if exists quiz_key_unit_seen on public.quiz_key;
create trigger quiz_key_unit_seen after update of rules on public.quiz_key
    for each row
    when (coalesce(old.rules->'unit_required' = 'true'::jsonb, false) is distinct from coalesce(new.rules->'unit_required' = 'true'::jsonb, false))
    execute function fv_private.quiz_key_unit_seen();
drop trigger if exists quiz_attempt_sent on public.quiz_attempt;
create trigger quiz_attempt_sent before update of sent_at on public.quiz_attempt
    for each row
    when (old.sent_at is null and new.sent_at is not null)
    execute function fv_private.quiz_try_sent();
drop trigger if exists quiz_passage_seen on public.quiz_passage;
create trigger quiz_passage_seen after update of title, text on public.quiz_passage
    for each row
    when (old.title is distinct from new.title or old.text is distinct from new.text)
    execute function fv_private.quiz_passage_seen();

-- == 5. The student's quiz_save, with the version the page showed ==
drop function if exists student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text);
create or replace function student_submit.quiz_save(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_question_id uuid, p_answer jsonb, p_ip_hash text, p_version integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _s  jsonb := student_submit._session_class(p_session_token, p_enrollment_id);
    _w  jsonb;
    _t  quiz_attempt%rowtype;
    _q  quiz_question%rowtype;
    _a  jsonb;
    _at timestamptz;
    _no jsonb;
begin
    if _s ? 'error' then
        return jsonb_build_object('ok', false, 'error', _s->>'error');
    end if;
    -- The quiz for key share before an answer is written: a question cannot be deleted under it.
    perform 1 from quiz z where z.assessment_id = p_assessment_id
       and exists (select 1 from assessment a where a.id = z.assessment_id and a.course_id = (_s->>'course_id')::uuid) for key share;
    _w := student_submit._quiz_window(p_assessment_id, (_s->>'course_id')::uuid, p_enrollment_id);
    if _w is null then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    perform pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(p_assessment_id::text || ':' || p_enrollment_id::text));
    select * into _t from quiz_attempt t where t.assessment_id = p_assessment_id and t.enrollment_id = p_enrollment_id and t.sent_at is null;
    if _t.id is null or _t.started_at is null then
        return jsonb_build_object('ok', false, 'error',
            case when exists (select 1 from quiz_attempt t where t.assessment_id = p_assessment_id and t.enrollment_id = p_enrollment_id
                                 and t.sent_at is not null) then 'sent' else 'not_found' end);
    end if;
    if _t.reopened_at is null and not (_w->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'quiz_closed');
    end if;
    select * into _q from quiz_question x where x.id = p_question_id and x.assessment_id = p_assessment_id and x.archived_at is null;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    -- The raw answer's shape for the question's kind; anything else is bad_answer. Null clears it.
    if p_answer is not null and jsonb_typeof(p_answer) <> 'null' then
        if _q.kind = 'choice' then
            if jsonb_typeof(p_answer) = 'array' then
                if jsonb_array_length(p_answer) between 1 and (case when _q.multiple then 20 else 1 end)
                   and not exists (select 1 from jsonb_array_elements(p_answer) r
                                    where not exists (select 1 from jsonb_array_elements(_q.choices) c where c->'id' = r))
                   and (select count(distinct r) from jsonb_array_elements(p_answer) r) = jsonb_array_length(p_answer) then
                    select jsonb_agg(r order by (r #>> '{}') collate "C") into _a from jsonb_array_elements(p_answer) r;
                end if;
            end if;
        elsif _q.kind = 'true_false' then
            if jsonb_typeof(p_answer) = 'boolean' then
                _a := p_answer;
            end if;
        -- 2026120506: the new kinds' answers, and a number with a unit or Fractions typed as text.
        elsif _q.kind in ('short', 'blanks', 'match', 'order') or (_q.kind = 'number' and jsonb_typeof(p_answer) = 'string') then
            _a := fv_private.quiz_answer_of(_q.kind, _q.choices, _q.body, p_answer);
        elsif _q.kind = 'number' then
            if jsonb_typeof(p_answer) = 'number' then
                if abs((p_answer #>> '{}')::numeric) <= 1e12 then
                    _a := p_answer;
                end if;
            end if;
        elsif jsonb_typeof(p_answer) = 'string' then
            -- White space at either end trimmed: ASCII's and the no-break spaces 160 and 8239, as every typed
            -- answer is (fv_private.quiz_answer_of; the student page's rule, shared/quiz-try-rules.js; 2026120702).
            _a := to_jsonb(btrim(p_answer #>> '{}', chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239)));
            if char_length(_a #>> '{}') not between 1 and 5000 then
                _a := null;
            end if;
        end if;
        if _a is null then
            return jsonb_build_object('ok', false, 'error', 'bad_answer', 'question_id', _q.id);
        end if;
    end if;
    _no := student_submit._write_limit((_s->>'card_id')::uuid, 'quiz', 600);
    if _no is not null then
        return _no;
    end if;
    if _a is null then
        delete from quiz_answer where attempt_id = _t.id and question_id = _q.id;
        _at := clock_timestamp();
    else
        -- 2026120901: the version the page showed the question at, taken only from the one this try was first shown
        -- (versions_shown, kept by quiz) to the question's own, else the question's own: a page can name no change
        -- the try never met, so a student cannot mark their own answer as given before a change.
        insert into quiz_answer (attempt_id, question_id, assessment_id, answer, saved_at, version)
        values (_t.id, _q.id, p_assessment_id, _a, clock_timestamp(),
                case when p_version between least(coalesce((_t.versions_shown->>(_q.id::text))::int, _q.version), _q.version) and _q.version
                     then p_version else _q.version end)
        on conflict (attempt_id, question_id) do update
            set answer = excluded.answer, saved_at = excluded.saved_at, given_points = null, given_level = null, note = null,
                version = excluded.version
        returning saved_at into _at;
    end if;
    -- 2026120901: the question's version now, and the questions this try answered before their latest change.
    return jsonb_build_object('ok', true, 'question_id', _q.id, 'saved_at', _at, 'version', _q.version,
                              'changed', fv_private.quiz_try_changed(_t.id));
end;
$function$;

revoke all on function student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text, integer) from public, anon, authenticated;
grant execute on function student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text, integer) to service_role;
do $grant$
begin
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        execute 'grant execute on function student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text, integer) to fv_student_submit';
    end if;
end
$grant$;

-- == 6. quiz and list_quiz_tries, one exact edit each ==
-- Each edit's text must be found exactly once in the live definition, or the file stops and nothing is changed. An
-- edit already as this file leaves it (a second run) is skipped. create or replace keeps each owner and grants.
do $patch$
declare
  _edits text[][] := array[
    -- function, text to find, replacement
    array['student_submit._quiz_questions(uuid,jsonb)',
          $a$               'body', case when k.kind = 'number' and k.body ? 'unit' and fv_private.quiz_unit_hidden(k.id)
                            then (k.body - 'unit') || jsonb_build_object('unit_hidden', true)
                            else k.body end,$a$,
          $a$               'body', fv_private.quiz_shown_body(k.id, k.kind, k.body),$a$],
    array['student_submit.quiz(text,uuid,uuid,text,boolean)',
          $a$
    _left := case when (_w->>'tries')::int = 0 then null else greatest((_w->>'tries')::int - _ord, 0) end;
    return jsonb_build_object($a$,
          $a$
    _left := case when (_w->>'tries')::int = 0 then null else greatest((_w->>'tries')::int - _ord, 0) end;
    -- 2026120901: the version of each question this open try is first shown, kept on the try, only for a question
    -- not shown it before (so it is written once a question, not on every open): quiz_save takes a version from the
    -- page only from that one to the question's own.
    if _t.id is not null and _t.sent_at is null then
        update quiz_attempt t
           set versions_shown = coalesce(t.versions_shown, '{}'::jsonb)
                                || (select jsonb_object_agg(x.id::text, x.version) from quiz_question x
                                     where x.assessment_id = p_assessment_id and x.archived_at is null
                                       and not coalesce(t.versions_shown, '{}'::jsonb) ? x.id::text)
         where t.id = _t.id
           and exists (select 1 from quiz_question x where x.assessment_id = p_assessment_id and x.archived_at is null
                          and not coalesce(t.versions_shown, '{}'::jsonb) ? x.id::text);
    end if;
    return jsonb_build_object($a$],
    array['student_submit.quiz(text,uuid,uuid,text,boolean)',
          $a$                              where a.attempt_id = _t.id), '{}'::jsonb));$a$,
          $a$                              where a.attempt_id = _t.id), '{}'::jsonb),
        -- 2026120901: each question's version, which the page sends back with an answer, and the questions this open
        -- try answered before the teacher's latest change to them (the student checks those again).
        'versions', case when _t.id is null then '{}'::jsonb
                         else coalesce((select jsonb_object_agg(x.id::text, x.version) from quiz_question x
                                         where x.assessment_id = p_assessment_id and x.archived_at is null), '{}'::jsonb) end,
        'changed', case when _t.id is not null and _t.sent_at is null then fv_private.quiz_try_changed(_t.id) else '[]'::jsonb end);$a$],
    array['public.list_quiz_tries(uuid)',
          $a$'given_points', a.given_points, 'given_level', a.given_level, 'note', a.note) order by a.question_id)$a$,
          $a$'given_points', a.given_points, 'given_level', a.given_level, 'note', a.note,
                                                                          -- 2026120901: given before a change made while the try was open.
                                                                          'before_change', coalesce(t.changed_at_send ? a.question_id::text, false)) order by a.question_id)$a$]
  ];
  _def  text;
  _new  text;
  _fn   text;
  _hits int;
  i     int;
begin
  for i in 1 .. array_length(_edits, 1) loop
    if _edits[i][1] is distinct from _fn then
      if _new <> _def then execute _new; end if;
      _fn := _edits[i][1];
      _def := pg_get_functiondef(to_regprocedure(_fn));
      _new := _def;
    end if;
    continue when position(_edits[i][3] in _new) > 0;   -- already as this file leaves it (a second run)
    _hits := (length(_new) - length(replace(_new, _edits[i][2], ''))) / length(_edits[i][2]);
    if _hits <> 1 then
      raise exception '% has % matches for the text to change, expected 1. Nothing was changed.', _fn, _hits;
    end if;
    _new := replace(_new, _edits[i][2], _edits[i][3]);
  end loop;
  if _new <> _def then execute _new; end if;
end
$patch$;

-- == 7. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)', 'a19e744cb9fc03bb26fb84a8ab6f71a2'),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', 'f45a35d6dd85b1b1c0261b377665365a'),
            ('public.list_quiz_tries(uuid)', 'cbd3dd99631ef1edce26b9b70dbfc51d'),
            ('student_submit._quiz_questions(uuid,jsonb)', 'd6d95110d58e1bdabee736d4bb9e5457'),
            ('fv_private.quiz_question_seen()', 'e519fc388e3acb77e2739a724a5e680b'),
            ('fv_private.quiz_key_unit_seen()', '6ca7b27b9c2ff45ab5b79e550ee58d35'),
            ('fv_private.quiz_passage_seen()', 'f98cdde9c26afdf63f5852a749b2ecde'),
            ('fv_private.quiz_try_changed(uuid)', '32c9a103a40c029e5968c41de111cb08'),
            ('fv_private.quiz_try_sent()', '0d41123ce731a3dd2da2f377e7dee29c'),
            ('fv_private.quiz_shown_body(uuid,text,jsonb)', '1e2ca9b8a94afb4b8082d7e1e87e2599'),
            ('fv_private.quiz_seen(text,jsonb,jsonb)', '4a441309d9d58d99fccfd88da070b91b')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        if has_function_privilege('anon', _f.fn, 'execute') then
            _bad := _bad || format('grant: %s may be run by a visitor', _f.fn);
        end if;
    end loop;
    if to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)') is not null then
        _bad := _bad || 'the six-argument quiz_save is still there'::text;
    end if;
    if not has_function_privilege('authenticated', 'public.list_quiz_tries(uuid)', 'execute') then
        _bad := _bad || 'grant: a teacher may not run list_quiz_tries'::text;
    end if;
    if has_function_privilege('authenticated', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)', 'execute')
       or not has_function_privilege('service_role', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)', 'execute') then
        _bad := _bad || 'grant: quiz_save is not the service role''s alone'::text;
    end if;
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit')
       and not has_function_privilege('fv_student_submit', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)', 'execute') then
        _bad := _bad || 'grant: fv_student_submit cannot run quiz_save'::text;
    end if;
    if exists (select 1 from unnest(array['fv_private.quiz_question_seen()', 'fv_private.quiz_key_unit_seen()',
                                          'fv_private.quiz_passage_seen()', 'fv_private.quiz_try_changed(uuid)',
                                          'fv_private.quiz_try_sent()', 'fv_private.quiz_shown_body(uuid,text,jsonb)',
                                          'fv_private.quiz_seen(text,jsonb,jsonb)']) f(fn)
                where has_function_privilege('authenticated', f.fn, 'execute') or has_function_privilege('service_role', f.fn, 'execute')) then
        _bad := _bad || 'grant: a teacher or the service role may run a new helper'::text;
    end if;
    if (select count(*) from pg_trigger t
         where (t.tgname, t.tgrelid) in (('quiz_question_seen', 'public.quiz_question'::regclass),
                                         ('quiz_key_unit_seen', 'public.quiz_key'::regclass),
                                         ('quiz_passage_seen', 'public.quiz_passage'::regclass),
                                         ('quiz_attempt_sent', 'public.quiz_attempt'::regclass))) <> 4 then
        _bad := _bad || 'a trigger is missing'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
