-- Quiz types: where the key and the answers of every new question type are kept (2026-12-05). NOT APPLIED.
-- T0 of the Quiz Answers Board build, Stage 4 (docs/plans/quiz-board-build-plan.md). The shapes and why:
-- docs/decisions/2026-12-05-quiz-type-storage.md. Rehearsal: local-test/sections/2026-12-05-quiz-types.md.
--
-- What broke: a question is one of four kinds, and save_quiz, the student's quiz_save and the student's view know only
-- those. This gives Short Answer, Fill in the Blanks, Matching, Ordering, a Number with a unit, a Passage and Text
-- assessed by level a place and a checked shape, once, so each type after it is app code only (shared/calc.js marks).
--
-- Adds: kinds short, blanks, match and order; quiz_question.body and passage_id; the table quiz_passage; quiz_key.rules
-- (key data: never sent to a student); quiz_answer.given_level; level_quiz_answer (a teacher's level on a text answer);
-- fv_private.quiz_answer_of (a new kind's answer as kept, for quiz_save and set_quiz_accepted).
-- Replaces whole, behind its live md5: save_quiz and student_submit._quiz_new_order. Patches in place, one exact edit at
-- a time, behind each live md5: quiz_json, _quiz_questions, quiz_save, set_quiz_accepted, mark_quiz_answer and
-- list_quiz_tries. Not changed: quiz_result, confirm_quiz, review_quiz_answer, _grade_copy.
-- Existing rows: none change. Every new column reads null; the kind and choices checks are widened, never narrowed.
--
-- Order: deploy the student-submit edge function first, then apply this. The app in teachers' browsers sends only the
-- four first kinds, built from named fields, so it saves as before.
-- quiz_result is only relied on (md5 guard). If 2026120505 replaces it first, retake its md5 from 0505's after-state and
-- rerun the harness's result scenario on top before applying this.
--
-- Guards: PostgreSQL 17; the running role owns the quiz tables and functions; every function relied on, replaced or
-- patched is the one tested, or as this file leaves it; the new names are missing or this file's; the tables have
-- live's columns, or this file's. Nothing depends on collation, locale, time zone, search path or role; ASCII only.
-- Locks: quiz_question, quiz_key and quiz_answer, access exclusive for a moment; past five seconds it stops: run again.
-- Apply, only on the owner's OK: local-test/quiz-types-live-fingerprints.sql (no rows), quiz-types-live-precheck.sql
-- (only count rows), this whole file as the migration quiz_types, quiz-types-live-postcheck.sql (every row ok).
-- Undo: local-test/quiz-types-undo.sql. PART 0 alone deletes nothing; the rest refuses while a new type is kept.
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
       or (select relowner from pg_class where oid = to_regclass('public.quiz_answer')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)')) is distinct from _me then
        raise exception 'Run this as the owner of the quiz tables and functions (% is not). Nothing was changed.', current_user;
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717'),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Replaced or patched: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7', '9e33af424986e7cf5c0e058232340412'),
            ('student_submit._quiz_new_order(uuid)', '60094583822902bdafa8b0623942e9ef', '956d51ea1a5234c91cb20fd855fecb57'),
            ('fv_private.quiz_json(uuid)', '1c8599062880527b4a8ad9abd4bb7b2b', 'dba6b553b4da4593c86be7f712101ea2'),
            ('student_submit._quiz_questions(uuid,jsonb)', '774274b707ad660b1d3f2d023edf13be', 'c67e15211574aa6dfb3acb9506448aef'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '106de8942ce40ccc9d51c35d2e4e328a', '54ac030fb8bc5a774f70d5a29a6387c3'),
            ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '1222e55ae9915bc81c6194abb8b9050e', '820c0e796b988a98e6a4a1f4918c369e'),
            ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97', 'a8480533e9755f21fcfd3c099206d16f'),
            ('public.list_quiz_tries(uuid)', '78f60342e82639073b9a30eb9d9ab44e', 'f74c48af8efd2dc251bbd4b7d43d9a1e')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- New: missing, or as this file makes it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('public.level_quiz_answer(uuid,uuid,integer,uuid)', '2eb83e0132ab87da65451793aad0bae5'),
            ('fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', '786247cc090c7bcabcbc31c50025a2e4')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% is there and is not this file''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p where p.proname in ('level_quiz_answer', 'quiz_answer_of')
                  and p.oid <> coalesce(to_regprocedure('public.level_quiz_answer(uuid,uuid,integer,uuid)'), 0)
                  and p.oid <> coalesce(to_regprocedure('fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)'), 0)) then
        raise exception 'A function named level_quiz_answer or quiz_answer_of is there with other arguments. Nothing was changed.';
    end if;
    for _f in
        select * from (values
            ('public.quiz_question',
             'id uuid not null, assessment_id uuid not null, position integer, kind text not null, prompt text not null, choices jsonb, multiple boolean not null, points numeric not null, tag_id uuid, archived_at timestamp with time zone, created_at timestamp with time zone not null, updated_at timestamp with time zone not null, for_everyone text',
             ', body jsonb, passage_id uuid'),
            ('public.quiz_key', 'question_id uuid not null, answer jsonb, tolerance numeric, why text, accepted jsonb', ', rules jsonb'),
            ('public.quiz_answer',
             'attempt_id uuid not null, question_id uuid not null, assessment_id uuid not null, answer jsonb not null, saved_at timestamp with time zone not null, given_points numeric, note text',
             ', given_level smallint')
        ) as v(t, cols, added)
    loop
        select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum)
          into _c from pg_attribute where attrelid = to_regclass(_f.t) and attnum > 0 and not attisdropped;
        if _c is distinct from _f.cols and _c is distinct from _f.cols || _f.added then
            raise exception '% does not have the columns this file was written against (found %). Nothing was changed.', _f.t, coalesce(_c, 'none: missing');
        end if;
    end loop;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum)
      into _c from pg_attribute where attrelid = to_regclass('public.quiz_passage') and attnum > 0 and not attisdropped;
    if _c is not null and _c <> 'id uuid not null, assessment_id uuid not null, title text not null, text text not null' then
        raise exception 'public.quiz_passage is there and is not this file''s (found %). Nothing was changed.', _c;
    end if;
end
$guard$;

-- == 1. The tables ==
create table if not exists public.quiz_passage (
    id            uuid primary key,
    assessment_id uuid not null references public.quiz(assessment_id) on delete cascade,
    title         text not null constraint quiz_passage_title_check check (char_length(title) between 1 and 200),
    text          text not null constraint quiz_passage_text_check check (char_length(text) between 1 and 10000),
    constraint quiz_passage_id_assessment_key unique (id, assessment_id)
);
create index if not exists quiz_passage_assessment_idx on public.quiz_passage (assessment_id);
alter table public.quiz_passage enable row level security;
revoke all on table public.quiz_passage from public, anon, authenticated, service_role;
comment on table public.quiz_passage is
    'A passage on a quiz (2026120506): a title and a text its questions sit under. Written only by save_quiz; a student reads it with its questions.';

alter table public.quiz_question add column if not exists body jsonb;
alter table public.quiz_question add column if not exists passage_id uuid;
alter table public.quiz_key add column if not exists rules jsonb;
alter table public.quiz_answer add column if not exists given_level smallint;
create index if not exists quiz_question_passage_idx on public.quiz_question (passage_id) where passage_id is not null;
do $checks$
begin
    if pg_get_constraintdef((select oid from pg_constraint where conrelid = 'public.quiz_question'::regclass
                                                            and conname = 'quiz_question_kind_check')) not like '%short%' then
        alter table public.quiz_question
            drop constraint quiz_question_kind_check,
            add constraint quiz_question_kind_check
                check (kind in ('choice', 'true_false', 'number', 'text', 'short', 'blanks', 'match', 'order')),
            drop constraint quiz_question_choices_check,
            add constraint quiz_question_choices_check check ((kind in ('choice', 'match', 'order')) = (choices is not null)
                and (choices is null or (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) between 2 and 20))),
            add constraint quiz_question_body_check check (jsonb_typeof(body) = 'object'),
            add constraint quiz_question_passage_fkey foreign key (passage_id, assessment_id)
                references public.quiz_passage(id, assessment_id) on delete set null (passage_id);
        -- A blank's or an item's answers are kept by its id: an object.
        alter table public.quiz_key add constraint quiz_key_rules_check check (jsonb_typeof(rules) = 'object'),
            drop constraint quiz_key_answer_check,
            add constraint quiz_key_answer_check check (answer is null or jsonb_typeof(answer) in ('array', 'boolean', 'number', 'object'));
        alter table public.quiz_answer add constraint quiz_answer_given_level_check check (given_level between 1 and 4),
            drop constraint quiz_answer_answer_check,
            add constraint quiz_answer_answer_check check (jsonb_typeof(answer) in ('array', 'boolean', 'number', 'object')
                or (jsonb_typeof(answer) = 'string' and char_length(answer #>> '{}') <= 5000));
    end if;
end
$checks$;
comment on column public.quiz_question.body is
    'What the kind shows the student beyond prompt and choices (2026120506, docs/decisions/2026-12-05-quiz-type-storage.md): number {unit, fractions}; text {long, levels}; blanks {parts, each blank {id}, bank}; match {items, each {id, text}, reuse}; any kind {picture}.';
comment on column public.quiz_question.passage_id is 'The passage the question sits under (quiz_passage), or null.';
comment on column public.quiz_key.rules is
    'How answers are marked (2026120506): short {ignore_caps, ignore_spaces, ignore_accents, others}; blanks {ignore_caps, ignore_spaces, ignore_accents}; match {score each|all}; order {score steps|all}; number with a unit, optional, {unit_required, missing_unit}. Key data: never sent to a student.';
comment on column public.quiz_answer.given_level is
    'The level a teacher gave a text answer assessed by level, 1 (Emerging) to 4 (Extending) (level_quiz_answer, 2026120506).';

-- == 2. save_quiz, whole ==
create or replace function public.save_quiz(p_assessment_id uuid, p_quiz jsonb, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _uuid4    constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
    -- White space at either end (ASCII's, the same under every collation).
    _ws       constant text := '^[[:space:]]+|[[:space:]]+$';
    _cached   jsonb;
    _made     int;
    _was      timestamptz;
    _prompt   text;
    _a        record;
    _answered boolean;
    _old_kind text;
    _old_mult boolean;
    _old_ch   jsonb;
    _old_body jsonb;
    _q        jsonb;
    _k        jsonb;
    _n        int;
    _id       uuid;
    _bad      text;
    _choices  jsonb;
    _multiple boolean;
    _body     jsonb;
    _b        jsonb;
    _blanks   jsonb;
    _items    jsonb;
    _rules    jsonb;
    _spelling boolean;
    _tag      uuid;
    _ans      jsonb;
    _tol      numeric;
    _why      text;
    _tags     uuid[];
    _keep     uuid[] := '{}';
    _passages jsonb := coalesce(p_quiz->'passages', '[]'::jsonb);
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'save_quiz');
    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- The stored reply holds no question or key: the same key again answers the quiz as it is now.
    if _cached is not null then
        return fv_private.quiz_json(p_assessment_id);
    end if;
    select a.score_mode, a.collab_mode into _a from assessment a where a.id = p_assessment_id for key share;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;

    -- Null: the quiz is removed, while no student has a try.
    if p_quiz is null or jsonb_typeof(p_quiz) = 'null' then
        perform 1 from quiz where assessment_id = p_assessment_id for update;
        if exists (select 1 from quiz_attempt where assessment_id = p_assessment_id) then
            raise exception 'has_tries' using errcode = '22023', detail = 'A student has started this quiz, so it cannot be removed.';
        end if;
        delete from quiz where assessment_id = p_assessment_id;
        perform fv_idem_store(p_idempotency_key, 'save_quiz', '{"saved": true}'::jsonb);
        return fv_private.quiz_json(p_assessment_id);
    end if;

    if _a.score_mode = 'dibels' or _a.collab_mode <> 'none' then
        raise exception 'not_offered' using errcode = '22023', detail = 'A quiz is not offered on a DIBELS, pair or group piece.';
    end if;
    -- 2026120506: passages may be left out (none).
    if (case when jsonb_typeof(p_quiz) <> 'object' then true
             else (select array_agg(k order by k collate "C") from jsonb_object_keys(p_quiz - 'passages') k) is distinct from
                  array['accept_until', 'add_total', 'after_due', 'counts', 'questions', 'shows', 'shuffle_choices', 'shuffle_questions',
                        'tries', 'updated_at'] end) then
        _bad := 'The quiz must have exactly its settings, updated_at and questions, and may have passages.';
    elsif coalesce(jsonb_typeof(p_quiz->'updated_at'), 'null') not in ('string', 'null')
       or (jsonb_typeof(p_quiz->'updated_at') = 'string' and (not pg_input_is_valid(p_quiz->>'updated_at', 'timestamptz')
           or p_quiz->>'updated_at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+([+-][0-9:]+|Z)$')) then
        _bad := 'updated_at must be the quiz''s updated_at as last read, or null for a new quiz.';
    elsif jsonb_typeof(p_quiz->'shuffle_questions') <> 'boolean' or jsonb_typeof(p_quiz->'shuffle_choices') <> 'boolean'
       or jsonb_typeof(p_quiz->'add_total') <> 'boolean' then
        _bad := 'Shuffle and Add a Total must be true or false.';
    elsif jsonb_typeof(p_quiz->'tries') <> 'number' or p_quiz->>'tries' not in ('0', '1', '2') then
        _bad := 'Tries must be 0, 1 or 2.';
    elsif jsonb_typeof(p_quiz->'counts') <> 'string' or p_quiz->>'counts' not in ('best', 'latest') then
        _bad := 'Counts must be best or latest.';
    elsif jsonb_typeof(p_quiz->'shows') <> 'string' or p_quiz->>'shows' not in ('grade', 'right', 'answers') then
        _bad := 'Shows must be grade, right or answers.';
    -- 2026120204: term = until the last day of the reporting term that holds the piece's due date
    -- (student_submit._quiz_window); no day is stored with it
    elsif jsonb_typeof(p_quiz->'after_due') <> 'string' or p_quiz->>'after_due' not in ('keep', 'stop', 'until', 'term') then
        _bad := 'After the due date must be keep, stop, until or term.';
    elsif (case when p_quiz->>'after_due' = 'until'
                then jsonb_typeof(p_quiz->'accept_until') <> 'string' or p_quiz->>'accept_until' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                     or not pg_input_is_valid(p_quiz->>'accept_until', 'date')
                else jsonb_typeof(p_quiz->'accept_until') <> 'null' end) then
        _bad := 'The last day must be a date (YYYY-MM-DD) with until, and null otherwise.';
    elsif jsonb_typeof(p_quiz->'questions') <> 'array' then
        _bad := 'Questions must be a list.';
    elsif jsonb_typeof(_passages) <> 'array' or jsonb_array_length(_passages) > 50
       or exists (select 1 from jsonb_array_elements(_passages) e
                   where case when jsonb_typeof(e) <> 'object' or e - 'id' - 'title' - 'text' <> '{}'::jsonb then true
                              when jsonb_typeof(e->'id') is distinct from 'string' or e->>'id' !~ _uuid4 then true
                              when jsonb_typeof(e->'title') is distinct from 'string' or jsonb_typeof(e->'text') is distinct from 'string' then true
                              else char_length(regexp_replace((e->>'title') collate "C", _ws, '', 'g')) not between 1 and 200
                                   or char_length(regexp_replace((e->>'text') collate "C", _ws, '', 'g')) not between 1 and 10000 end)
       or (select count(distinct (e->>'id') collate "C") from jsonb_array_elements(_passages) e) <> jsonb_array_length(_passages) then
        _bad := 'Passages must each have an id (a random version-4 UUID used once), a title (1 to 200 characters) and a text (1 to 10000 characters), 50 at most.';
    end if;
    if _bad is not null then
        raise exception 'bad_quiz' using errcode = '22023', detail = _bad;
    end if;
    if jsonb_array_length(p_quiz->'questions') > 100 then
        raise exception 'too_many_questions' using errcode = '22023', detail = 'A quiz has 100 questions at most.';
    end if;

    -- Locks, in the contract's order: the quiz's row, then the piece's competencies.
    insert into quiz (assessment_id) values (p_assessment_id) on conflict (assessment_id) do nothing;
    get diagnostics _made = row_count;
    select z.updated_at into _was from quiz z where z.assessment_id = p_assessment_id for update;
    -- Saved somewhere else since this was read (another tab, an old payload): nothing is written.
    if (case when _made = 1 then jsonb_typeof(p_quiz->'updated_at') = 'string'
             else (p_quiz->>'updated_at')::timestamptz is distinct from _was end) then
        raise exception 'stale' using errcode = '22023', detail = 'This quiz was changed somewhere else. Open it again before saving.';
    end if;
    perform 1 from assessment_tag where assessment_id = p_assessment_id for key share;
    select coalesce(array_agg(tag_id order by tag_id), '{}') into _tags
      from (select x.tag_id from assessment_tag x where x.assessment_id = p_assessment_id for key share) x;
    update quiz set shuffle_questions = (p_quiz->>'shuffle_questions')::boolean, shuffle_choices = (p_quiz->>'shuffle_choices')::boolean,
                    tries = (p_quiz->>'tries')::smallint, counts = p_quiz->>'counts', shows = p_quiz->>'shows',
                    add_total = (p_quiz->>'add_total')::boolean, after_due = p_quiz->>'after_due',
                    accept_until = (p_quiz->>'accept_until')::date, updated_at = now()
     where assessment_id = p_assessment_id;
    -- 2026120506: the passages, each this quiz's own.
    insert into quiz_passage (id, assessment_id, title, text)
    select (e->>'id')::uuid, p_assessment_id, regexp_replace((e->>'title') collate "C", _ws, '', 'g'),
           regexp_replace((e->>'text') collate "C", _ws, '', 'g')
      from jsonb_array_elements(_passages) e
        on conflict (id) do update set title = excluded.title, text = excluded.text
     where quiz_passage.assessment_id = excluded.assessment_id;
    if exists (select 1 from jsonb_array_elements(_passages) e join quiz_passage p on p.id = (e->>'id')::uuid
                where p.assessment_id <> p_assessment_id) then
        raise exception 'bad_quiz' using errcode = '22023', detail = 'A passage''s id is another quiz''s.';
    end if;

    for _q, _n in select v, o from jsonb_array_elements(p_quiz->'questions') with ordinality x(v, o) loop
        _bad := null; _id := null; _answered := false; _choices := null; _tag := null; _ans := null; _tol := null; _why := null;
        _k := _q->'key';
        if (case when jsonb_typeof(_q) <> 'object' then true
                 else _q - 'id' - 'kind' - 'prompt' - 'choices' - 'multiple' - 'points' - 'tag_id' - 'key' - 'body' - 'passage_id' <> '{}'::jsonb
                      or not (_q ? 'kind' and _q ? 'prompt' and _q ? 'points' and _q ? 'tag_id' and _q ? 'key') end) then
            _bad := 'its fields';
        elsif jsonb_typeof(_q->'id') = 'string' and not pg_input_is_valid(_q->>'id', 'uuid') then
            _bad := 'its id';
        elsif coalesce(jsonb_typeof(_q->'id'), 'null') not in ('string', 'null') then
            _bad := 'its id';
        end if;
        if _bad is null and jsonb_typeof(_q->'id') = 'string' then
            _id := (_q->>'id')::uuid;
            select x.kind, x.multiple, x.choices, x.body, exists (select 1 from quiz_answer a where a.question_id = x.id)
              into _old_kind, _old_mult, _old_ch, _old_body, _answered from quiz_question x where x.id = _id and x.assessment_id = p_assessment_id;
            if not found or _id = any(_keep) then
                _bad := 'its id is not a question of this quiz, or is there twice';
            end if;
        end if;
        _multiple := case when jsonb_typeof(_q->'multiple') = 'boolean' then (_q->>'multiple')::boolean else false end;
        _body := case when jsonb_typeof(_q->'body') = 'object' then _q->'body' end;
        _rules := case when jsonb_typeof(_k->'rules') = 'object' then _k->'rules' end;
        _spelling := jsonb_typeof(_rules->'ignore_caps') = 'boolean' and jsonb_typeof(_rules->'ignore_spaces') = 'boolean'
                     and jsonb_typeof(_rules->'ignore_accents') = 'boolean';
        if _bad is not null then
            null;
        elsif jsonb_typeof(_q->'kind') is distinct from 'string'
              or _q->>'kind' not in ('choice', 'true_false', 'number', 'text', 'short', 'blanks', 'match', 'order') then
            _bad := 'its kind';
        elsif jsonb_typeof(_q->'prompt') is distinct from 'string'
              or char_length(regexp_replace((_q->>'prompt') collate "C", _ws, '', 'g')) not between 1 and 1000 then
            _bad := 'its question (1 to 1000 characters)';
        elsif coalesce(jsonb_typeof(_q->'multiple'), 'null') not in ('boolean', 'null') or (_multiple and _q->>'kind' <> 'choice') then
            _bad := 'Several Right (only on a choice question)';
        elsif jsonb_typeof(_q->'points') is distinct from 'number' or (_q->>'points')::numeric not between 0 and 100 then
            _bad := 'its points (0 to 100)';
        elsif jsonb_typeof(_q->'tag_id') = 'string' and (not pg_input_is_valid(_q->>'tag_id', 'uuid') or (_q->>'tag_id')::uuid <> all(_tags)) then
            _bad := 'its competency is not one of this piece''s';
        elsif coalesce(jsonb_typeof(_q->'tag_id'), 'null') not in ('string', 'null') then
            _bad := 'its competency';
        elsif coalesce(jsonb_typeof(_q->'passage_id'), 'null') not in ('string', 'null')
              or (jsonb_typeof(_q->'passage_id') = 'string'
                  and not exists (select 1 from jsonb_array_elements(_passages) e where e->>'id' = _q->>'passage_id')) then
            _bad := 'its passage is not one of this quiz''s';
        elsif _q->>'kind' in ('choice', 'match', 'order') then
            if jsonb_typeof(_q->'choices') is distinct from 'array' or jsonb_array_length(_q->'choices') not between 2 and 20 then
                _bad := 'its choices (2 to 20)';
            elsif exists (select 1 from jsonb_array_elements(_q->'choices') e
                           where case when jsonb_typeof(e) <> 'object' or e - 'id' - 'text' <> '{}'::jsonb then true
                                      when jsonb_typeof(e->'id') is distinct from 'string' or e->>'id' !~ _uuid4 then true
                                      when jsonb_typeof(e->'text') is distinct from 'string' then true
                                      else char_length(regexp_replace((e->>'text') collate "C", _ws, '', 'g')) not between 1 and 300 end)
               or (select count(distinct (e->>'id') collate "C") from jsonb_array_elements(_q->'choices') e) <> jsonb_array_length(_q->'choices') then
                _bad := 'its choices (each an id, a random version-4 UUID used once, and 1 to 300 characters)';
            else
                select jsonb_agg(jsonb_build_object('id', e->>'id', 'text', regexp_replace((e->>'text') collate "C", _ws, '', 'g')) order by o)
                  into _choices
                  from jsonb_array_elements(_q->'choices') with ordinality c(e, o);
            end if;
        elsif coalesce(jsonb_typeof(_q->'choices'), 'null') <> 'null' then
            _bad := 'its choices (only on a choice, matching or ordering question)';
        end if;
        -- What the kind shows the student beyond its question and choices; on any kind a picture's id (T6).
        _b := _body - 'picture';
        _blanks := (select jsonb_agg(e->'id') from jsonb_array_elements(case when jsonb_typeof(_b->'parts') = 'array' then _b->'parts' end) e
                     where jsonb_typeof(e) = 'object');
        _items := (select jsonb_agg(e->'id') from jsonb_array_elements(case when jsonb_typeof(_b->'items') = 'array' then _b->'items' end) e);
        if _bad is null then
            _bad := case
                when coalesce(jsonb_typeof(_q->'body'), 'null') not in ('object', 'null') or _body = '{}'::jsonb or octet_length(_q->>'body') > 20000
                     or (_body ? 'picture' and coalesce(_body->>'picture', '') !~ _uuid4) then 'its body'
                when _q->>'kind' = 'number'
                     and not (_b - 'unit' - 'fractions' = '{}'::jsonb and coalesce(_b->'fractions', 'true') = 'true'
                              and (not _b ? 'unit' or (jsonb_typeof(_b->'unit') = 'string'
                                   and char_length(regexp_replace((_b->>'unit') collate "C", _ws, '', 'g')) between 1 and 20))) then
                    'its unit (1 to 20 characters) and Fractions'
                when _q->>'kind' = 'text'
                     and not (_b - 'long' - 'levels' = '{}'::jsonb and coalesce(jsonb_typeof(_b->'long'), 'boolean') = 'boolean'
                              and (not _b ? 'levels'
                                   or (jsonb_typeof(_b->'levels') = 'array' and jsonb_array_length(_b->'levels') = 4
                                       and not exists (select 1 from jsonb_array_elements(_b->'levels') e
                                                        where case when jsonb_typeof(e) <> 'string' then true
                                                                   else char_length(regexp_replace((e #>> '{}') collate "C", _ws, '', 'g')) not between 1 and 300 end)))) then
                    'its Long Answer and levels (four descriptors of 1 to 300 characters)'
                when _q->>'kind' = 'blanks'
                     and not coalesce(_b - 'parts' - 'bank' = '{}'::jsonb and jsonb_typeof(_b->'parts') = 'array' and jsonb_array_length(_b->'parts') <= 200
                              and not exists (select 1 from jsonb_array_elements(_b->'parts') e
                                               where case when jsonb_typeof(e) = 'object' then e - 'id' <> '{}'::jsonb or coalesce(e->>'id', '') !~ _uuid4
                                                          when jsonb_typeof(e) <> 'string' then true
                                                          else char_length(e #>> '{}') not between 1 and 1000 end)
                              and jsonb_array_length(_blanks) between 1 and 20
                              and (select count(distinct e) from jsonb_array_elements(_blanks) e) = jsonb_array_length(_blanks)
                              and (not _b ? 'bank'
                                   or (jsonb_typeof(_b->'bank') = 'array' and jsonb_array_length(_b->'bank') between 1 and 40
                                       and not exists (select 1 from jsonb_array_elements(_b->'bank') e
                                                        where case when jsonb_typeof(e) <> 'string' then true
                                                                   else char_length(e #>> '{}') not between 1 and 200 end))), false) then
                    'its sentence (1 to 20 blanks, each an id used once) and Word Bank'
                when _q->>'kind' = 'match'
                     and not coalesce(_b - 'items' - 'reuse' = '{}'::jsonb and jsonb_typeof(_b->'reuse') = 'boolean'
                              and jsonb_typeof(_b->'items') = 'array' and jsonb_array_length(_b->'items') between 2 and 20
                              and not exists (select 1 from jsonb_array_elements(_b->'items') e
                                               where case when jsonb_typeof(e) <> 'object' or e - 'id' - 'text' <> '{}'::jsonb then true
                                                          when coalesce(e->>'id', '') !~ _uuid4 or jsonb_typeof(e->'text') <> 'string' then true
                                                          else char_length(regexp_replace((e->>'text') collate "C", _ws, '', 'g')) not between 1 and 300 end)
                              and (select count(distinct e) from jsonb_array_elements(_items) e) = jsonb_array_length(_items), false) then
                    'its items to match (2 to 20, each an id used once and 1 to 300 characters)'
                when _q->>'kind' in ('choice', 'true_false', 'short', 'order') and _b <> '{}'::jsonb then
                    'its body (only a picture on this kind)'
            end;
        end if;
        -- The key.
        if _bad is null then
            if (case when jsonb_typeof(_k) is distinct from 'object' then true else _k - 'answer' - 'tolerance' - 'why' - 'rules' <> '{}'::jsonb end) then
                _bad := 'its answer key';
            elsif coalesce(jsonb_typeof(_k->'why'), 'null') not in ('string', 'null')
                  or char_length(regexp_replace((_k->>'why') collate "C", _ws, '', 'g')) > 500 then
                _bad := 'its why line (500 characters at most)';
            elsif coalesce(jsonb_typeof(_k->'tolerance'), 'null') <> 'null' and (_q->>'kind' <> 'number'
                  or jsonb_typeof(_k->'tolerance') <> 'number' or (_k->>'tolerance')::numeric not between 0 and 1e12) then
                _bad := 'its tolerance (0 to 10^12, on a number question only)';
            elsif coalesce(jsonb_typeof(_k->'rules'), 'null') not in ('object', 'null')
                  or not coalesce(case _q->>'kind'
                          when 'short' then _rules - 'ignore_caps' - 'ignore_spaces' - 'ignore_accents' - 'others' = '{}'::jsonb
                                            and _spelling and _rules->>'others' in ('wrong', 'assess')
                          when 'blanks' then _rules - 'ignore_caps' - 'ignore_spaces' - 'ignore_accents' = '{}'::jsonb and _spelling
                          when 'match' then _rules - 'score' = '{}'::jsonb and _rules->>'score' in ('each', 'all')
                          when 'order' then _rules - 'score' = '{}'::jsonb and _rules->>'score' in ('steps', 'all')
                          when 'number' then _rules is null
                                             or (_rules - 'unit_required' - 'missing_unit' = '{}'::jsonb and _b ? 'unit'
                                                 and jsonb_typeof(_rules->'unit_required') = 'boolean'
                                                 and _rules->>'missing_unit' in ('wrong', 'assess'))
                          else _rules is null end, false) then
                _bad := 'its marking rules';
            elsif _q->>'kind' = 'choice' then
                if jsonb_typeof(_k->'answer') is distinct from 'array' or jsonb_array_length(_k->'answer') = 0
                   or (not _multiple and jsonb_array_length(_k->'answer') <> 1)
                   or exists (select 1 from jsonb_array_elements(_k->'answer') r
                               where jsonb_typeof(r) <> 'string' or not exists (select 1 from jsonb_array_elements(_choices) c where c->>'id' = r #>> '{}'))
                   or (select count(distinct r) from jsonb_array_elements(_k->'answer') r) <> jsonb_array_length(_k->'answer') then
                    _bad := 'its right answer (one of its choices, or with Several Right one or more)';
                else
                    select jsonb_agg(r order by (r #>> '{}') collate "C") into _ans from jsonb_array_elements(_k->'answer') r;
                end if;
            elsif _q->>'kind' = 'true_false' then
                if jsonb_typeof(_k->'answer') is distinct from 'boolean' then _bad := 'its right answer (true or false)'; else _ans := _k->'answer'; end if;
            elsif _q->>'kind' = 'number' then
                if jsonb_typeof(_k->'answer') is distinct from 'number' or abs((_k->>'answer')::numeric) > 1e12 then
                    _bad := 'its right answer (a number, -10^12 to 10^12)';
                else
                    _ans := _k->'answer';
                end if;
            elsif _q->>'kind' = 'short' then
                if jsonb_typeof(_k->'answer') is distinct from 'array' or jsonb_array_length(_k->'answer') not between 1 and 20
                   or exists (select 1 from jsonb_array_elements(_k->'answer') r
                               where case when jsonb_typeof(r) <> 'string' then true
                                          else char_length(r #>> '{}') not between 1 and 200
                                               or r #>> '{}' <> regexp_replace((r #>> '{}') collate "C", _ws, '', 'g') end)
                   or (select count(distinct r) from jsonb_array_elements(_k->'answer') r) <> jsonb_array_length(_k->'answer') then
                    _bad := 'its accepted answers (1 to 20, each 1 to 200 characters with no space at either end, each once)';
                else
                    _ans := _k->'answer';
                end if;
            -- Fill in the Blanks: each blank's id to the answers it accepts; Matching: each item's id to its match's.
            elsif _q->>'kind' in ('blanks', 'match') then
                if jsonb_typeof(_k->'answer') is distinct from 'object'
                   or (select jsonb_agg(to_jsonb(x) order by x collate "C") from jsonb_object_keys(_k->'answer') x)
                      is distinct from (select jsonb_agg(e order by (e #>> '{}') collate "C") from jsonb_array_elements(coalesce(_blanks, _items)) e)
                   or exists (select 1 from jsonb_each(_k->'answer') r
                               where case when _q->>'kind' = 'match' then not exists (select 1 from jsonb_array_elements(_choices) c where c->'id' = r.value)
                                          when jsonb_typeof(r.value) <> 'array' or jsonb_array_length(r.value) not between 1 and 20 then true
                                          else exists (select 1 from jsonb_array_elements(r.value) w
                                                        where case when jsonb_typeof(w) <> 'string' then true
                                                                   else char_length(w #>> '{}') not between 1 and 200
                                                                        or w #>> '{}' <> regexp_replace((w #>> '{}') collate "C", _ws, '', 'g') end) end)
                   or (_q->>'kind' = 'match' and not (_b->>'reuse')::boolean
                       and (select count(distinct r.value) from jsonb_each(_k->'answer') r) <> jsonb_array_length(_items)) then
                    _bad := case when _q->>'kind' = 'match' then 'its matches (one of its choices for each item, each once unless Matches Can Repeat)'
                                 else 'its answers for each blank (1 to 20 a blank, each 1 to 200 characters with no space at either end)' end;
                else
                    _ans := _k->'answer';
                end if;
            -- Ordering: the items are kept in the right order, so a try's starting order can be kept from it.
            elsif _q->>'kind' = 'order' then
                if _k->'answer' is distinct from (select jsonb_agg(c->'id' order by o) from jsonb_array_elements(_choices) with ordinality x(c, o)) then
                    _bad := 'its right order (its items'' ids, in the order the items are listed)';
                else
                    _ans := _k->'answer';
                end if;
            elsif coalesce(jsonb_typeof(_k->'answer'), 'null') <> 'null' then
                _bad := 'its right answer (none on a text question)';
            end if;
        end if;
        if _bad is not null then
            raise exception 'bad_quiz' using errcode = '22023', detail = format('Question %s: %s.', _n, _bad);
        end if;
        _tag := case when jsonb_typeof(_q->'tag_id') = 'string' then (_q->>'tag_id')::uuid end;
        _tol := case when jsonb_typeof(_k->'tolerance') = 'number' then (_k->>'tolerance')::numeric end;
        _why := nullif(regexp_replace((_k->>'why') collate "C", _ws, '', 'g'), '');
        _prompt := regexp_replace((_q->>'prompt') collate "C", _ws, '', 'g');
        -- What may not change once a question has answers.
        if _answered then
            if _old_kind <> _q->>'kind' or _old_mult <> _multiple then
                raise exception 'kind_locked' using errcode = '22023',
                    detail = format('Question %s has answers, so its kind and Several Right cannot change.', _n);
            end if;
            -- Answers name choices, blanks and items by id, so they may move but not come or go.
            if (select array_agg(c->>'id' order by (c->>'id') collate "C") from jsonb_array_elements(_old_ch) c)
               is distinct from (select array_agg(c->>'id' order by (c->>'id') collate "C") from jsonb_array_elements(_choices) c)
               or (select array_agg(e->>'id' order by (e->>'id') collate "C") from jsonb_array_elements(_old_body->'parts') e where jsonb_typeof(e) = 'object')
                  is distinct from (select array_agg(e #>> '{}' order by (e #>> '{}') collate "C") from jsonb_array_elements(_blanks) e)
               or (select array_agg(e->>'id' order by (e->>'id') collate "C") from jsonb_array_elements(_old_body->'items') e)
                  is distinct from (select array_agg(e #>> '{}' order by (e #>> '{}') collate "C") from jsonb_array_elements(_items) e) then
                raise exception 'choices_locked' using errcode = '22023',
                    detail = format('Question %s has answers, so a choice, blank or item cannot be added or removed.', _n);
            end if;
        end if;
        if _id is null then
            insert into quiz_question (assessment_id, position, kind, prompt, choices, multiple, points, tag_id, body, passage_id)
            values (p_assessment_id, _n, _q->>'kind', _prompt, _choices, _multiple, (_q->>'points')::numeric, _tag, _body,
                    (_q->>'passage_id')::uuid)
            returning id into _id;
        else
            update quiz_question set position = _n, kind = _q->>'kind', prompt = _prompt, choices = _choices,
                                     multiple = _multiple, points = (_q->>'points')::numeric, tag_id = _tag,
                                     body = _body, passage_id = (_q->>'passage_id')::uuid,
                                     archived_at = null, updated_at = now()
             where id = _id;
        end if;
        insert into quiz_key (question_id, answer, tolerance, why, rules) values (_id, _ans, _tol, _why, _rules)
            on conflict (question_id) do update set answer = excluded.answer, tolerance = excluded.tolerance, why = excluded.why,
                                                    rules = excluded.rules;
        _keep := _keep || _id;
    end loop;

    -- Left out: archived when an answer names it, else deleted with its key.
    update quiz_question q set archived_at = now(), position = null, updated_at = now()
     where q.assessment_id = p_assessment_id and q.archived_at is null and q.id <> all(_keep)
       and exists (select 1 from quiz_answer a where a.question_id = q.id);
    delete from quiz_question q where q.assessment_id = p_assessment_id and q.archived_at is null and q.id <> all(_keep);
    delete from quiz_passage p where p.assessment_id = p_assessment_id
       and not exists (select 1 from jsonb_array_elements(_passages) e where e->>'id' = p.id::text);

    perform fv_idem_store(p_idempotency_key, 'save_quiz', '{"saved": true}'::jsonb);
    return fv_private.quiz_json(p_assessment_id);
end;
$function$;

-- == 3. _quiz_new_order, whole ==
create or replace function student_submit._quiz_new_order(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    -- Every active question, shuffled when the quiz says so, else in position order, a passage's questions together
    -- in their order; each choice question's choices, shuffled when the quiz says so, else in the teacher's order. A
    -- matching question's matches and an ordering question's items are always shuffled and never start in the
    -- teacher's order (there the matches may line up with their items, and the items are the right order).
    -- seed orders what a question added later brings (_quiz_questions). Made once, when a try starts. random() is drawn
    -- in the innermost select: a window function would draw it again for every row it reads.
    select jsonb_build_object(
        'seed', gen_random_uuid(),
        'questions', coalesce((select jsonb_agg(x.id order by x.r, x.first, x.position, x.id)
                                 from (select y.id, y.position, min(y.position) over u as first, max(y.r) over u as r
                                         from (select y.*, case when z.shuffle_questions then random() end as r
                                                 from quiz_question y where y.assessment_id = z.assessment_id and y.archived_at is null) y
                                       window u as (partition by coalesce(y.passage_id, y.id))) x), '[]'::jsonb),
        'choices', coalesce((select jsonb_object_agg(x.id::text, case when x.kind in ('match', 'order') and s.mixed = s.given then s.back else s.mixed end)
                               from quiz_question x
                               cross join lateral (
                                   select jsonb_agg(e->'id' order by case when z.shuffle_choices or x.kind <> 'choice' then random() end, t) as mixed,
                                          jsonb_agg(e->'id' order by t) as given,
                                          jsonb_agg(e->'id' order by t desc) as back
                                     from jsonb_array_elements(x.choices) with ordinality c(e, t)) s
                              where x.assessment_id = z.assessment_id and x.archived_at is null
                                and x.kind in ('choice', 'match', 'order')), '{}'::jsonb))
      from quiz z where z.assessment_id = p_assessment_id;
$function$;

-- == 4. level_quiz_answer, new ==
create or replace function public.level_quiz_answer(p_attempt_id uuid, p_question_id uuid, p_level integer, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- The level a teacher gives a text answer assessed by level, 1 (Emerging) to 4 (Extending), or null to clear it, on a
-- sent try of the teacher's own class (as mark_quiz_answer gives points). Writes no score.
declare
    _cached jsonb;
    _t      record;
    _q      record;
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'level_quiz_answer');
    if _cached is not null then
        return _cached;
    end if;
    select t.assessment_id, t.sent_at into _t from quiz_attempt t join enrollment e on e.id = t.enrollment_id
     where t.id = p_attempt_id and e.withdrawn_at is null;
    if not found or not fv_owns_assessment(_t.assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    perform 1 from assessment where id = _t.assessment_id for key share;
    perform 1 from quiz where assessment_id = _t.assessment_id for key share;
    select x.kind, x.body into _q from quiz_question x where x.id = p_question_id and x.assessment_id = _t.assessment_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if _t.sent_at is null then
        raise exception 'not_sent' using errcode = '22023', detail = 'This try has not been sent.';
    end if;
    if _q.kind <> 'text' or not coalesce(_q.body ? 'levels', false) then
        raise exception 'not_level' using errcode = '22023', detail = 'Only a text answer assessed by level is given a level.';
    end if;
    if p_level not between 1 and 4 then
        raise exception 'bad_level' using errcode = '22023', detail = 'A level is 1 (Emerging) to 4 (Extending), or none.';
    end if;
    update quiz_answer set given_level = p_level
     where attempt_id = p_attempt_id and question_id = p_question_id
    returning jsonb_build_object('answer', jsonb_build_object('attempt_id', attempt_id, 'question_id', question_id,
                                                             'given_level', given_level)) into _out;
    if _out is null then raise exception 'not found' using errcode = 'P0002'; end if;
    perform fv_idem_store(p_idempotency_key, 'level_quiz_answer', _out);
    return _out;
end;
$function$;
revoke all on function public.level_quiz_answer(uuid, uuid, integer, uuid) from public, anon, service_role;
grant execute on function public.level_quiz_answer(uuid, uuid, integer, uuid) to authenticated;

-- == 5. quiz_answer_of, new ==
create or replace function fv_private.quiz_answer_of(p_kind text, p_choices jsonb, p_body jsonb, p_answer jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
    -- A student's answer to a short answer, fill in the blanks, matching or ordering question, or to a number with a
    -- unit or Fractions typed as text, as it is kept; null when it is not of the question's shape. Text is trimmed of
    -- white space at either end (ASCII's). quiz_save keeps it; Count As Right keeps one (set_quiz_accepted).
    select case
        when p_kind in ('short', 'number') then
            (select to_jsonb(s) from regexp_replace((p_answer #>> '{}') collate "C", '^[[:space:]]+|[[:space:]]+$', '', 'g') s
              where jsonb_typeof(p_answer) = 'string' and (p_kind = 'short' or p_body ? 'unit' or p_body ? 'fractions')
                and char_length(s) between 1 and (case when p_kind = 'short' then 200 else 100 end))
        -- Each blank's id to its text, a blank left empty left out; each item's id to its match's id, one left out
        -- unmatched. At least one.
        when p_kind in ('blanks', 'match') and jsonb_typeof(p_answer) = 'object' then
            (select jsonb_object_agg(r.key, r.v) filter (where r.v <> '""'::jsonb)
               from (select e.key, case when p_kind = 'match' then e.value
                                        else to_jsonb(regexp_replace((e.value #>> '{}') collate "C", '^[[:space:]]+|[[:space:]]+$', '', 'g')) end as v,
                            exists (select 1 from jsonb_array_elements(case when p_kind = 'match' then p_body->'items' else p_body->'parts' end) x
                                     where x->>'id' = e.key)
                            and case when p_kind = 'match' then exists (select 1 from jsonb_array_elements(p_choices) c where c->'id' = e.value)
                                     else jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') <= 200 end as fits
                       from jsonb_each(p_answer) e) r
             having bool_and(r.fits))
        -- Every item's id once, in the student's order.
        when p_kind = 'order' and jsonb_typeof(p_answer) = 'array' then
            case when jsonb_array_length(p_answer) = jsonb_array_length(p_choices)
                      and not exists (select 1 from jsonb_array_elements(p_answer) r
                                       where not exists (select 1 from jsonb_array_elements(p_choices) c where c->'id' = r))
                      and (select count(distinct r) from jsonb_array_elements(p_answer) r) = jsonb_array_length(p_answer) then p_answer end
    end;
$function$;
revoke all on function fv_private.quiz_answer_of(text, jsonb, jsonb, jsonb) from public, anon, authenticated, service_role;

-- == 6. The six patched in place ==
-- One exact edit at a time to each live definition. Each must match the number of times written, or the migration
-- stops and nothing is changed. An edit already as this file leaves it is skipped (a second run). create or replace
-- keeps each function's owner and grants.
do $migration$
declare
  _edits text[][] := array[
    -- function, text to find, replacement, times it must be found
    array['fv_private.quiz_json(uuid)',
          $a$'why', k.why, 'accepted', k.accepted)) as j$a$,
          $a$'why', k.why, 'accepted', k.accepted, 'rules', k.rules)) as j$a$, '1'],
    array['fv_private.quiz_json(uuid)',
          $a$        'archived', coalesce((select jsonb_agg(j order by archived_at, id) from q where archived_at is not null), '[]'::jsonb));$a$,
          $a$        'archived', coalesce((select jsonb_agg(j order by archived_at, id) from q where archived_at is not null), '[]'::jsonb),
        -- 2026120506: the quiz's passages; a question names its own (passage_id).
        'passages', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'text', p.text) order by p.id)
                                from quiz_passage p where p.assessment_id = p_assessment_id), '[]'::jsonb));$a$, '1'],
    array['student_submit._quiz_questions(uuid,jsonb)',
          $a$        select x.id, x.position, x.kind, x.prompt, x.points, x.multiple, x.choices,$a$,
          $a$        select x.id, x.position, x.kind, x.prompt, x.points, x.multiple, x.choices, x.body, x.passage_id,$a$, '1'],
    array['student_submit._quiz_questions(uuid,jsonb)',
          $a$'points', k.points, 'multiple', k.multiple,$a$,
          $a$'points', k.points, 'multiple', k.multiple,
               -- 2026120506: what the kind shows the student (no key data), and the passage it sits under.
               'body', k.body,
               'passage', (select jsonb_build_object('id', p.id, 'title', p.title, 'text', p.text) from quiz_passage p where p.id = k.passage_id),$a$, '1'],
    array['student_submit._quiz_questions(uuid,jsonb)',
          $a$               'choices', (select jsonb_agg(jsonb_build_object('id', e->'id', 'text', e->'text')
                                            order by (select min(o.n) from jsonb_array_elements_text(p_order->'choices'->(k.id::text))
                                                                      with ordinality o(id, n) where o.id = (e->>'id') collate "C") nulls last, t)
                             from jsonb_array_elements(k.choices) with ordinality c(e, t)))$a$,
          $a$               -- 2026120506: a matching or ordering question's choices the try's order does not name (it came
               -- later) are mixed by the try's seed and never shown in the teacher's order, which for an ordering is
               -- its right order (save_quiz keeps the items in it).
               'choices', (select case when k.kind in ('match', 'order') and s.ids = s.given then s.back else s.mixed end
                             from (select jsonb_agg(m.v order by m.n nulls last, m.h, m.t) as mixed,
                                          jsonb_agg(m.v order by m.n desc nulls first, m.h desc, m.t desc) as back,
                                          jsonb_agg(m.v->'id' order by m.n nulls last, m.h, m.t) as ids, jsonb_agg(m.v->'id' order by m.t) as given
                                     from (select jsonb_build_object('id', e->'id', 'text', e->'text') as v, t,
                                                  (select min(o.n) from jsonb_array_elements_text(p_order->'choices'->(k.id::text))
                                                                   with ordinality o(id, n) where o.id = (e->>'id') collate "C") as n,
                                                  case when k.kind in ('match', 'order')
                                                       then md5(coalesce(p_order->>'seed', p_order::text) || (e->>'id')) collate "C" end as h
                                             from jsonb_array_elements(k.choices) with ordinality c(e, t)) m) s))$a$, '1'],
    array['student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)',
          $a$        elsif _q.kind = 'number' then
            if jsonb_typeof(p_answer) = 'number' then$a$,
          $a$        -- 2026120506: the new kinds' answers, and a number with a unit or Fractions typed as text.
        elsif _q.kind in ('short', 'blanks', 'match', 'order') or (_q.kind = 'number' and jsonb_typeof(p_answer) = 'string') then
            _a := fv_private.quiz_answer_of(_q.kind, _q.choices, _q.body, p_answer);
        elsif _q.kind = 'number' then
            if jsonb_typeof(p_answer) = 'number' then$a$, '1'],
    array['student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)',
          $a$given_points = null, note = null$a$,
          $a$given_points = null, given_level = null, note = null$a$, '1'],
    array['public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)',
          $a$    if _q.kind <> 'text' then
        raise exception 'not_text' using errcode = '22023', detail = 'Only a text answer is given points by hand.';$a$,
          $a$    -- 2026120506: a short answer or a number To Assess is given points by hand too.
    if _q.kind not in ('text', 'short', 'number') then
        raise exception 'not_text' using errcode = '22023', detail = 'Only a text, short answer or number answer is given points by hand.';$a$, '1'],
    array['public.set_quiz_accepted(uuid,jsonb,boolean,uuid)',
          $a$    select x.assessment_id, x.kind, x.multiple, x.choices into _q$a$,
          $a$    select x.assessment_id, x.kind, x.multiple, x.choices, x.body into _q$a$, '1'],
    array['public.set_quiz_accepted(uuid,jsonb,boolean,uuid)',
          $a$    else
        if jsonb_typeof(p_answer) is distinct from 'number'$a$,
          $a$    -- 2026120506: the new kinds' answers, and a number typed as text, as quiz_save keeps them.
    elsif _q.kind <> 'number' or jsonb_typeof(p_answer) = 'string' then
        _ans := fv_private.quiz_answer_of(_q.kind, _q.choices, _q.body, p_answer);
        if _ans is null then
            raise exception 'bad_answer' using errcode = '22023', detail = 'The answer is not of this question''s shape.';
        end if;
    else
        if jsonb_typeof(p_answer) is distinct from 'number'$a$, '1'],
    array['public.list_quiz_tries(uuid)',
          $a$'given_points', a.given_points, 'note', a.note)$a$,
          $a$'given_points', a.given_points, 'given_level', a.given_level, 'note', a.note)$a$, '1']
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

-- == 7. Everything is as the header says ==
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
            ('public.save_quiz(uuid,jsonb,uuid)', '9e33af424986e7cf5c0e058232340412'),
            ('student_submit._quiz_new_order(uuid)', '956d51ea1a5234c91cb20fd855fecb57'),
            ('fv_private.quiz_json(uuid)', 'dba6b553b4da4593c86be7f712101ea2'),
            ('student_submit._quiz_questions(uuid,jsonb)', 'c67e15211574aa6dfb3acb9506448aef'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '54ac030fb8bc5a774f70d5a29a6387c3'),
            ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '820c0e796b988a98e6a4a1f4918c369e'),
            ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'a8480533e9755f21fcfd3c099206d16f'),
            ('public.list_quiz_tries(uuid)', 'f74c48af8efd2dc251bbd4b7d43d9a1e'),
            ('public.level_quiz_answer(uuid,uuid,integer,uuid)', '2eb83e0132ab87da65451793aad0bae5'),
            ('fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', '786247cc090c7bcabcbc31c50025a2e4')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
    end loop;
    select string_agg(w, ', ' order by w collate "C") into _got
      from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
              from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
             where p.oid = to_regprocedure('public.level_quiz_answer(uuid,uuid,integer,uuid)') and a.grantee <> p.proowner) x;
    if _got is distinct from 'authenticated' then
        _bad := _bad || format('grant: level_quiz_answer may be run by %s, not authenticated', coalesce(_got, 'its owner only'));
    end if;
    if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                where p.oid = to_regprocedure('fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)') and a.grantee <> p.proowner) then
        _bad := _bad || 'grant: a role other than its owner may run quiz_answer_of'::text;
    end if;
    if not coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.quiz_passage')), false)
       or exists (select 1 from pg_policy where polrelid = to_regclass('public.quiz_passage'))
       or has_table_privilege('anon', 'public.quiz_passage', 'select, insert, update, delete')
       or has_table_privilege('authenticated', 'public.quiz_passage', 'select, insert, update, delete')
       or has_table_privilege('service_role', 'public.quiz_passage', 'select, insert, update, delete') then
        _bad := _bad || 'public.quiz_passage: row security off, a policy, or a client role may touch it'::text;
    end if;
    if (select count(*) from pg_constraint where conname in ('quiz_question_body_check', 'quiz_question_passage_fkey',
            'quiz_key_rules_check', 'quiz_answer_given_level_check')) <> 4
       or pg_get_constraintdef((select oid from pg_constraint where conrelid = 'public.quiz_question'::regclass
                                                               and conname = 'quiz_question_kind_check')) not like '%order%' then
        _bad := _bad || 'a constraint is missing'::text;
    end if;
    -- The key: no student_submit function but quiz_result names quiz_key.
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'student_submit' and p.proname <> 'quiz_result' and p.prokind in ('f', 'p')
                  and strpos(pg_get_functiondef(p.oid), 'quiz_key') > 0) then
        _bad := _bad || 'a student_submit function other than quiz_result names quiz_key'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new function at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
