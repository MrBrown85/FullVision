-- Quiz: an item added during a try takes a fair place, and one trim rule for every typed answer (2026-12-07).
-- Not applied when this was written. Must land before Fill in the Blanks, Matching and Ordering (Stage 4, T2 to T4)
-- are built. Rehearsal: local-test/sections/2026-12-07-quiz-added-items.md. The rules:
-- docs/decisions/2026-12-07-quiz-added-items-and-trim.md.
--
-- THIS FILE CHANGES NO ROW AND NO GRADE. It replaces one function whole and patches one in place.
--
-- == What broke, and why this file ==
-- 1. A matching question's matches and an ordering question's items are shuffled once, when a try starts
--    (_quiz_new_order), and the try keeps that order (quiz_attempt.question_order). A match or item the teacher adds
--    to the question after a student's try started is not in that order, and _quiz_questions listed it after the
--    ones the order names ("nulls last"). An ordering question's items are saved in the right order, so an item
--    added at the end was always shown last, which is where the key has it: its place gave the answer away.
-- 2. The student page trimmed only ASCII white space from a typed answer, while the server trims the no-break spaces
--    (160 and 8239) a French keyboard puts before punctuation too, on a short answer, a blank and a number typed as
--    text (fv_private.quiz_answer_of), and only ASCII white space on a Text answer (quiz_save). The page now trims
--    them all by one rule (shared/quiz-try-rules.js), and this file gives quiz_save's Text answer the same rule.
--
-- == What it changes ==
--   student_submit._quiz_questions   replaced whole. A matching or ordering question's matches or items: each is
--                                    given md5(the try's seed || its id); those the try's order names take those
--                                    values back in rising order, in the order's order, so they keep their order;
--                                    then all are sorted. An item the order does not name lands at any place with
--                                    the same chance, and the same place each time the try opens. With nothing
--                                    added, the order is the try's order exactly, as before; a question added whole
--                                    is mixed by the seed, as before. A choice question's choices, the questions'
--                                    order and everything else the student sees are as before.
--   student_submit.quiz_save         one exact edit: a Text answer is trimmed of ASCII white space and the no-break
--                                    spaces 160 and 8239, as every other typed answer already is.
-- Its owner and grants stay (create or replace).
--
-- == What it does not change ==
-- No row. No answer already kept (a Text answer saved with a no-break space at an end keeps it; the next save trims
-- it). No grade: marking is shared/calc.js's, and it reads the answers as kept. _quiz_new_order, quiz, quiz_result,
-- quiz_answer_of and the edge function are not touched; quiz and quiz_result read the choices through
-- _quiz_questions, so both show the new order. The app in students' browsers sends what it sent.
--
-- == What applying it accepts ==
-- On a try in progress, a matching or ordering question that had an item added since the try started shows its items
-- in a new order, once: the added item takes its drawn place. Until Matching and Ordering are built (T3, T4), no
-- question of those kinds exists, so nothing a student sees changes now.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17 with UTF8; the running role owns both functions;
-- each is the one live has (or, on a second run, as this file leaves it) and the only one of its name. Its last step
-- checks both came out as written and no visitor or teacher may run them.
--
-- == What it does not depend on ==
-- Collation: the draws are sorted, and ids compared, under collation "C". Locale, time zone, search path (each keeps its own;
-- the file sets its own), the applying role (its ownership is checked; no grant changes). Version: the guard stops on
-- anything but 17. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- None on a table. Each function is replaced in a moment; a quiz open or a save in flight finishes first.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C.
--   0. local-test/quiz-added-items-live-precheck.sql, read-only. Expected: only the count rows.
--   1. This whole file as one migration named quiz_added_items.
--   2. local-test/quiz-added-items-live-postcheck.sql. Every row ok.
--   3. migrations/baseline/ and schema.sql in this pull request are as live will be after the apply.
-- The app in this pull request may go out before or after. Undo: local-test/quiz-added-items-undo.sql.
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
    if pg_encoding_to_char((select encoding from pg_database where datname = current_database())) <> 'UTF8' then
        raise exception 'This database is not UTF8 (chr(8239) needs it). Nothing was changed.';
    end if;
    if exists (select 1 from pg_proc p
                where p.oid in (to_regprocedure('student_submit._quiz_questions(uuid,jsonb)'),
                                to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'))
                  and p.proowner is distinct from _me) then
        raise exception 'Run this as the owner of _quiz_questions and quiz_save (% is not). Nothing was changed.', current_user;
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('student_submit._quiz_questions(uuid,jsonb)', 'c2695cc7d4f7a6f3f595388fdb36eaa0', '45b77116ae56a65b8686021536d40c17'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '54ac030fb8bc5a774f70d5a29a6387c3', 'f9db4df40fe4c349eeca8c96ba26e911')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    if (select count(*) from pg_proc where pronamespace = 'student_submit'::regnamespace and proname in ('_quiz_questions', 'quiz_save')) <> 2 then
        raise exception '_quiz_questions or quiz_save is not one function. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. _quiz_questions, whole ==
CREATE OR REPLACE FUNCTION student_submit._quiz_questions(p_assessment_id uuid, p_order jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    -- The active questions in this order: those it names, as it names them, then any added since, by position.
    -- Numbered 1, 2, ... Only what a student may see: no key, no competency, no position, nothing archived.
    -- A choice question's choices: those the order names, as it names them, then any added since, in the teacher's
    -- order. A matching question's matches and an ordering question's items (2026120702): each is given
    -- md5(seed || id); those the order names take those values back in rising order, in the order's order, so they
    -- keep it; then all are sorted. One added since the try started (the order does not name it) lands at any place
    -- with the same chance, the same place each time, and never where the key has it by rule (an ordering's items are
    -- saved in the right order). A question added whole is mixed by the seed alone.
    with q as (
        select x.id, x.position, x.kind, x.prompt, x.points, x.multiple, x.choices, x.body, x.passage_id,
               (select min(o.n) from jsonb_array_elements_text(p_order->'questions') with ordinality o(id, n)
                 where o.id = x.id::text collate "C") as n
          from quiz_question x where x.assessment_id = p_assessment_id and x.archived_at is null),
    k as (select q.*, row_number() over (order by q.n nulls last, q.position, q.id) as num from q)
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', k.id, 'number', k.num, 'kind', k.kind, 'prompt', k.prompt, 'points', k.points, 'multiple', k.multiple,
               -- 2026120506: what the kind shows the student (no key data), and the passage it sits under.
               'body', k.body,
               'passage', (select jsonb_build_object('id', p.id, 'title', p.title, 'text', p.text) from quiz_passage p where p.id = k.passage_id),
               'choices', (with c as (
                               -- Each choice: its place in the order (none if added since), and its draw.
                               select x.e, x.t,
                                      (select min(o.n) from jsonb_array_elements_text(p_order->'choices'->(k.id::text))
                                                       with ordinality o(id, n) where o.id = (x.e->>'id') collate "C") as n,
                                      md5(coalesce(p_order->>'seed', p_order::text) || (x.e->>'id')) as h
                                 from jsonb_array_elements(k.choices) with ordinality x(e, t)),
                           -- The r-th choice the order names, and the r-th smallest draw among them.
                           named as (select c.t, row_number() over (order by c.n, c.t) as r from c where c.n is not null),
                           drawn as (select c.h, row_number() over (order by c.h collate "C") as r from c where c.n is not null)
                           select jsonb_agg(jsonb_build_object('id', c.e->'id', 'text', c.e->'text')
                                            order by case when k.kind in ('match', 'order') then coalesce(d.h, c.h) end collate "C",
                                                     c.n nulls last, c.t)
                             from c left join named m on m.t = c.t left join drawn d on d.r = m.r))
               order by k.num), '[]'::jsonb)
      from k;
$function$;

-- == 3. quiz_save: a Text answer trimmed as every typed answer is ==
-- One exact edit to the live definition; it must match once, or the file stops and nothing is changed. Already as
-- this file leaves it (a second run): left alone.
do $patch$
declare
    _fn   constant text := 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)';
    _from constant text := $a$            -- White space at either end trimmed (ASCII's, the same under every collation).
            _a := to_jsonb(regexp_replace((p_answer #>> '{}') collate "C", '^[[:space:]]+|[[:space:]]+$', '', 'g'));$a$;
    _to   constant text := $a$            -- White space at either end trimmed: ASCII's and the no-break spaces 160 and 8239, as every typed
            -- answer is (fv_private.quiz_answer_of; the student page's rule, shared/quiz-try-rules.js; 2026120702).
            _a := to_jsonb(btrim(p_answer #>> '{}', chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239)));$a$;
    _def  text := pg_get_functiondef(to_regprocedure(_fn));
    _hits int;
begin
    if position(_to in _def) > 0 then
        return;
    end if;
    _hits := (length(_def) - length(replace(_def, _from, ''))) / length(_from);
    if _hits <> 1 then
        raise exception '% has % matches for its Text trim, expected 1. Nothing was changed.', _fn, _hits;
    end if;
    execute replace(_def, _from, _to);
end
$patch$;

-- == 4. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'f9db4df40fe4c349eeca8c96ba26e911')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        -- Never run by a visitor or a teacher: the edge function's alone, as before.
        if has_function_privilege('anon', _f.fn, 'execute') or has_function_privilege('authenticated', _f.fn, 'execute') then
            _bad := _bad || format('grant: %s may be run by a visitor or a teacher', _f.fn);
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
