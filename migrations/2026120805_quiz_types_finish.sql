-- The last database pieces the quiz question types need before the quizTypes build switch turns on (2026-12-08).
-- NOT APPLIED when this was written. After 2026120803 (quiz_level), applied on live. It does not need 2026120804
-- (quiz_pictures), which changes none of the functions here. Rehearsal: local-test/sections/2026-12-08-quiz-types-finish.md.
--
-- THIS FILE CHANGES NO ROW AND NO GRADE. It adds eight small functions and two triggers, replaces two student-page
-- functions whole and patches two teacher functions with one exact edit each, all behind live's md5s.
--
-- == What broke, and why this file ==
-- 1. Unit Required showed the unit. A Number With a Unit whose key has Unit Required (quiz_key.rules.unit_required,
--    docs/decisions/2026-12-05-quiz-type-storage.md 6) marks a right number typed without the unit Wrong or To Assess,
--    yet student_submit._quiz_questions sent the question's body as it is, so the student's page printed the unit
--    beside the box: the student copied it and the rule tested nothing.
-- 2. Passages. (a) A question added under a passage after a student started the quiz was listed by the server last,
--    after every question the try already had, while the student's page, Preview as a Student and Demo Mode moved it
--    under its passage (quizKeepPassages, shared/quiz-try-rules.js): the server's numbers and the student's disagreed.
--    (b) In a shuffled quiz, _quiz_new_order gave every question a draw and placed a passage by the highest of its
--    questions' draws, so a passage of five questions came near the end far more often than a single question.
-- 3. Short Answer in the class bundle. get_class_bundle's quiz_assessing (2026120507) names the students whose sent
--    Text answer waits to be assessed, so a Return from the Gradebook or the phone leaves them out and names them. A
--    Short Answer the key does not take waits too in shared/calc.js (its Other Answers To Assess, the default), but
--    the bundle did not count it, so such a Return gave a grade with that answer at 0. A Number With a Unit typed
--    without the unit Unit Required asks for (Missing Unit To Assess) waits in calc.js too, and was not counted either.
-- 4. An Ordering question could start in the right order (half the time with two items), and an order left untouched
--    counts as Not Answered, so a student who saw it was right had to move it and move it back.
--
-- == What it adds ==
--   fv_private.quiz_unit_hidden(question)  true when the question's key has Unit Required. The only way the student's
--                             functions learn anything of the key: one yes or no. Only student_submit.quiz_result may
--                             name quiz_key among the student's functions, and it still is the only one.
--   fv_private.quiz_spelled(text, rules)   shared/calc.js's quizSpelled, step for step, for the bundle. NFC; Ignore
--                             Extra Spaces makes each run of JavaScript's white space one space and trims the ends;
--                             Ignore Capitals lowers it under pg_c_utf8 (Unicode's simple mapping, whatever the
--                             database's collation); Ignore Accents strips U+0300 to U+036F from its NFD form. Two
--                             letters lower otherwise in JavaScript: capital I with a dot (U+0130), turned here into i
--                             and a dot above as JavaScript does, and capital sigma (U+03A3), lowered to a final sigma
--                             at a word's end, for which this gives null (the caller cannot be sure). PostgreSQL 17
--                             reads Unicode 15.1 and a browser may read a later one: a letter added since is neither
--                             normalized nor lowered here. Every such difference makes an answer look unlike the key,
--                             never alike, so the student is named, never returned with an answer still to assess.
--   fv_private.quiz_short_waits(answer, key answer, accepted, rules)  whether a sent Short Answer waits To Assess as
--                             calc.js marks it, with no override and no points given: no key answer and no answer
--                             counted as right is the answer exactly or spelled as it is. Where quiz_spelled cannot be
--                             sure, it waits. No key, it waits.
--   fv_private.quiz_number_waits(answer, body, key answer, tolerance, accepted, rules)  whether a sent Number With a
--                             Unit waits To Assess as calc.js's quizNumberResult marks it: Unit Required with Missing
--                             Unit To Assess, the unit typed not the question's, the number the key's within its
--                             tolerance on paper, and no answer counted as right with the same number and unit. Built
--                             on three more, each calc.js's or shared/quiz-number.js's own rule: quiz_number_read
--                             (quizNumberRead: the text trimmed, a mixed number, a fraction or a decimal with a point
--                             or comma, then the unit; doubles, as JavaScript reads and adds them; a stored number no
--                             double holds reads as JavaScript reads it, 0, or as no number past 10^300, and never
--                             stops the bundle), quiz_number_unit (quizNumberUnit: NFC, lowered, white space and a
--                             closing full stop taken out; null with a capital sigma) and quiz_on_paper (_onPaper: the
--                             double's exact value, from its bits, to 12 significant digits, a half up). A unit it
--                             cannot compare for sure counts as different: it waits.
--   fv_private.quiz_key_touch()            trigger function: a key's answer, Within, accepted answers or rules changed
--                             in value moves the class's version, as a changed question does (2026120507), so every
--                             device reads quiz_assessing again.
--   trigger course_sync_cursor_quiz_key_gradebook on public.quiz_key, after an update of answer, tolerance, accepted
--                             or rules that changes one of them.
--   trigger course_sync_cursor_quiz_question_body_gradebook on public.quiz_question, after an update of body that
--                             changes its unit or Fractions (quiz_number_waits reads them): the existing
--                             _touch_course_sync_cursor_from_trigger('gradebook', 'assessment'), as 2026120507's
--                             triggers on a question's points and kind.
-- None may be run by a visitor, a teacher or the service role (revoked by name). The six helpers set no search_path:
-- a call then changes no setting, which a function called once an answer cannot afford; every name in them is
-- pg_catalog's, searched first whatever the path, or written with its schema.
--
-- == What it changes that exists ==
--   student_submit._quiz_questions  replaced whole, behind its md5. Two changes: (1) a number question with a unit
--                             whose key has Unit Required is sent with no unit and "unit_hidden": true in its body;
--                             (2) the questions are listed as before (the try's order, then any added since by
--                             position), then a passage's questions are put together where the first of them is, the
--                             rest in that order: quizKeepPassages, so the server's list and numbers are what the
--                             student's page already shows. A try with no passage, or whose passages are together
--                             already (every try _quiz_new_order made), is listed exactly as before. (3) an
--                             ordering question the try's order names none of (added whole since the try started),
--                             mixed by the seed, is mixed again by the seed and #1, #2 ... #11 if the mix comes out in
--                             the right order, as shared/quiz-try-rules.js's quizTryChoices does for Demo Mode and
--                             Preview as a Student.
--   student_submit._quiz_new_order  replaced whole, behind its md5. One draw a block (a passage's questions, or a
--                             question under none) instead of the highest of its questions' draws, so a passage is as
--                             likely to come first as a single question. Without Shuffle Questions the order is as
--                             before. An ordering question's items never start in the right order: a draw that comes
--                             out so is drawn again (up to twelve draws), so each other order is as likely; two items
--                             always start the wrong way round (an untouched order counts as Not Answered, so a
--                             student who saw it right had to move it and back). Only a try started after the apply is made by it; every try's stored
--                             order stays as it is.
--   public.get_class_bundle   one exact edit: quiz_assessing also names a student whose grade on the piece waits as a
--                             draft and who has a sent Short Answer that quiz_short_waits says waits, or a sent Number
--                             With a Unit that quiz_number_waits says waits, under the same conditions as a Text answer
--                             (no points given, no override, the question not archived, dropped or given full points,
--                             the student not Not Submitted or Excused, not a Complete/Incomplete piece). Every
--                             student is read, a draft, a returned grade or none: a grade this device makes a draft
--                             later (typed by hand, or a returned grade edited) moves the class's version as the
--                             device's own echo and does not reload the bundle, so a list of drafts alone would let
--                             Return give that grade with an answer still to assess. Each student's answers are read
--                             only until one waits, the key's rules before the answer. Text answers are named as
--                             before. Time, the review's case (six quizzes of 40 Short Answers and Numbers With a Unit,
--                             30 students, PostgreSQL 17.12 on a Mac): 4.4 ms before the file; 13 ms with it, answers
--                             waiting; 66 ms with no answer waiting, every answer read to the end, the most it reads
--                             (local-test quiz_types_finish.py perf).
--   public.set_quiz_accepted  one exact edit: the class's lock (_grade_return_lock_first) after the piece and its quiz,
--                             before the key's row, since the new trigger takes it through the class's version. The
--                             order every quiz writer takes: piece, quiz, class, then rows.
-- Owners and grants stay (create or replace). The student-submit edge function in the same pull request passes
-- unit_hidden on.
--
-- == What it does not change ==
-- No row: no try's stored order, no answer, key, marking, score or copy. No grade: calc.js marks every answer as
-- before. A try's stored order of an ordering question's items is kept as it is, even one in the right order. A
-- Short Answer's and a Number With a Unit's own marking and Count As Right are as they were; only the bundle's list
-- of who waits grows.
--
-- == What applying it accepts ==
-- Nothing a student or teacher sees changes until the quizTypes build switch is on: the pre-check counts the
-- questions it touches. On live, read only, 2026-12-08 (after 2026120804): 0 Number With a Unit questions with Unit
-- Required, 0 sent answers on Unit Required To Assess questions, 0 sent Short Answers with no points or override, 0
-- with a capital sigma, 0 Ordering questions, 0 passages, 0 tries whose listed order moves. A teacher's change to a
-- key, or to a question's unit or Fractions, now moves the class's version, as a changed question does: another
-- device reads the bundle again. Count As Right waits for a Return or a
-- score save in the same class to finish, as Confirm does.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17 and its encoding UTF8 (normalize and pg_c_utf8
-- need it); the collation pg_c_utf8 is there; the running role owns what it patches and the quiz_key table; each of
-- the four functions it replaces or patches is the one live has, or as this file leaves it (a second run); the
-- functions it calls are live's; the new functions are absent or this file's; each trigger is absent or this file's;
-- each edit's text is found exactly once. Its last step checks every md5, the trigger and the grants.
--
-- == What it does not depend on ==
-- Collation and locale: quiz_spelled and quiz_number_unit lower under pg_c_utf8 by name and compare with collate
-- "C"; white space and accents are matched by code points from chr() under collate "C", never by a named class; the
-- passage grouping and the draws sort by numbers, uuids and md5s under "C". Time zone: nothing reads a time. Version:
-- the guard stops on anything but 17. Search path: the file sets its own; the two student-page functions, the bundle,
-- set_quiz_accepted, quiz_unit_hidden and the trigger function pin theirs; the six helpers name only pg_catalog's
-- objects (searched first whatever the path) and fv_private's by schema. The applying role: its ownership is
-- checked; grants are set by name. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- quiz_key and quiz_question: share row exclusive while each trigger is made, for a moment; a Save or Count As Right in flight is waited
-- for up to five seconds, past which the file stops with "lock timeout" and nothing is applied: run it again. Each
-- function is replaced in a moment. Once applied: set_quiz_accepted takes the piece (key share), the quiz (key
-- share), the class's lock, then the key's row; save_quiz already takes the class's lock after the quiz and before
-- any question or key row (2026120507), and is the only writer of a question's body. The triggers take the class's
-- lock after the key's or question's row, which every such writer already holds, so no writer takes the class's lock
-- after a row lock. No student path writes quiz_key or quiz_question.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C.
--   0. local-test/quiz-types-finish-live-precheck.sql, read-only. Expected: only the count rows.
--   1. This whole file as one migration named quiz_types_finish.
--   2. local-test/quiz-types-finish-live-postcheck.sql. Every row ok.
--   3. Deploy the student-submit edge function from this pull request's merge (it passes unit_hidden on). Until then
--      the edge function leaves unit_hidden out: the student sees no unit either way, and a Unit Required question
--      without Fractions is drawn as a plain number box.
--   4. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- Undo: local-test/quiz-types-finish-undo.sql. It puts the four functions back byte for byte, drops the two triggers
-- and the eight new functions. It deletes no row.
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
        raise exception 'This database is not UTF8. Nothing was changed.';
    end if;
    if not exists (select 1 from pg_collation where collname = 'pg_c_utf8' and collprovider = 'b') then
        raise exception 'The collation pg_c_utf8 is not here. Nothing was changed.';
    end if;
    if exists (select 1 from pg_proc p
                where p.oid in (to_regprocedure('student_submit._quiz_questions(uuid,jsonb)'),
                                to_regprocedure('student_submit._quiz_new_order(uuid)'),
                                to_regprocedure('public.get_class_bundle(uuid,bigint)'),
                                to_regprocedure('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)'))
                  and p.proowner is distinct from _me)
       or (select relowner from pg_class where oid = to_regclass('public.quiz_key')) is distinct from _me
       or (select nspowner from pg_namespace where nspname = 'fv_private') is distinct from _me then
        raise exception 'Run this as the owner of the functions it patches, the quiz_key table and fv_private (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
            ('public.save_quiz(uuid,jsonb,uuid)', '7451c53dc2ab32a435431866e8b27353'),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '606955fa0f0010656eabbd8eb187c4c6'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', '0032aafee443fb255a08226dbe256fbe')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Replaced or patched: as live has it, or as this file leaves it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17', 'ecd2deb4726f41d8c61b8587f1e221fc'),
            ('student_submit._quiz_new_order(uuid)', '8303f7bac78e3026473a56e7e9de7929', '228c204183510957587d892752c0a4c5'),
            ('public.get_class_bundle(uuid,bigint)', 'd4a7746139c21204ada79f487decb663', 'f1a9e13f5b152e62feeda5f5fb3d934b'),
            ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'a8480533e9755f21fcfd3c099206d16f', 'cd248a5baed76c86c268ff175f083533')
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
            ('fv_private.quiz_unit_hidden(uuid)', 'ebe8b3bbe6ceffda94fe2ac1c5a140b3'),
            ('fv_private.quiz_spelled(text,jsonb)', 'ddfffc6748b06e74cef65b1df48b204b'),
            ('fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb)', '93318727292749165377bfeb14057068'),
            ('fv_private.quiz_on_paper(double precision)', '8add8efde6dbeb0137c88c6ce827f867'),
            ('fv_private.quiz_number_unit(text)', '4622e176234fdf37d7fa6cf6af8d1465'),
            ('fv_private.quiz_number_read(jsonb,jsonb)', 'f9654342018cfbbb21d237dcdfe9c302'),
            ('fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb)', 'bf8edcd224c3ff953b0a4e79543d90f7'),
            ('fv_private.quiz_key_touch()', '12378a8998248f5509d246ab46560d8a')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% is there and is not this file''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'fv_private'
                  and p.proname in ('quiz_unit_hidden', 'quiz_spelled', 'quiz_short_waits', 'quiz_key_touch', 'quiz_on_paper',
                                    'quiz_number_unit', 'quiz_number_read', 'quiz_number_waits')
                  and p.oid not in (coalesce(to_regprocedure('fv_private.quiz_unit_hidden(uuid)'), 0),
                                    coalesce(to_regprocedure('fv_private.quiz_spelled(text,jsonb)'), 0),
                                    coalesce(to_regprocedure('fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb)'), 0),
                                    coalesce(to_regprocedure('fv_private.quiz_key_touch()'), 0),
                                    coalesce(to_regprocedure('fv_private.quiz_on_paper(double precision)'), 0),
                                    coalesce(to_regprocedure('fv_private.quiz_number_unit(text)'), 0),
                                    coalesce(to_regprocedure('fv_private.quiz_number_read(jsonb,jsonb)'), 0),
                                    coalesce(to_regprocedure('fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb)'), 0))) then
        raise exception 'A function of a new name is there with other arguments. Nothing was changed.';
    end if;
    if exists (select 1 from pg_trigger t where t.tgrelid = to_regclass('public.quiz_key') and not t.tgisinternal
                  and (t.tgname <> 'course_sync_cursor_quiz_key_gradebook'
                       or t.tgfoid <> coalesce(to_regprocedure('fv_private.quiz_key_touch()'), 0))) then
        raise exception 'quiz_key has a trigger this file does not know. Nothing was changed.';
    end if;
    if exists (select 1 from pg_trigger t where t.tgrelid = to_regclass('public.quiz_question') and not t.tgisinternal
                  and t.tgname = 'course_sync_cursor_quiz_question_body_gradebook'
                  and t.tgfoid <> to_regprocedure('public._touch_course_sync_cursor_from_trigger()')) then
        raise exception 'quiz_question has a trigger of this file''s name that is not this file''s. Nothing was changed.';
    end if;
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where (n.nspname = 'student_submit' and p.proname in ('_quiz_questions', '_quiz_new_order'))
            or (n.nspname = 'public' and p.proname in ('get_class_bundle', 'set_quiz_accepted'))) <> 4 then
        raise exception 'One of the four functions this file changes is not one function. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The new functions ==
-- The rules of shared/calc.js and shared/quiz-number.js, step for step, for get_class_bundle's quiz_assessing. They
-- take what they read as arguments (the caller joins the key once), and the caller reads the key's rules first, so a
-- function runs only on an answer that could wait, and only for a student whose grade waits as a draft.
-- They carry no search_path setting, so a call costs no settings change and a short one can be folded into the
-- query: every name in them is pg_catalog's, which is searched first whatever the path, or written with its schema.
-- Unicode: PostgreSQL 17 reads Unicode 15.1; a browser may read a later one. A letter added since 15.1 is neither
-- normalized nor lowered here; there are few, and each makes the server see an answer as unlike the key, never alike:
-- the student is named, never returned with an answer still to assess.
create or replace function fv_private.quiz_unit_hidden(p_question_id uuid)
 returns boolean
 language sql
 stable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
    -- 2026120805: whether a Number With a Unit's key has Unit Required. The student types the unit, so the student's
    -- page must not print it (student_submit._quiz_questions). Nothing of the key goes back but this yes or no.
    select coalesce((select k.rules->'unit_required' = 'true'::jsonb from public.quiz_key k where k.question_id = p_question_id), false);
$function$;

create or replace function fv_private.quiz_spelled(p_text text, p_rules jsonb)
 returns text
 language sql
 immutable
as $function$
    -- 2026120805: a Short Answer as its key's Spelling switches read it, shared/calc.js's quizSpelled step for step.
    -- NFC first. Ignore Extra Spaces: each run of JavaScript's white space (tab, line feed, vertical tab, form feed,
    -- carriage return, the space separators, the line and paragraph separators and the byte order mark) is one space,
    -- then the ends are trimmed. Ignore Capitals: lowered under pg_c_utf8, Unicode's simple mapping whatever the
    -- database's collation. toLowerCase differs from it on capital I with a dot, which becomes i and a dot above (done
    -- here first), and on capital sigma, lowered to a final sigma at a word's end: with one this gives null, as it
    -- cannot be sure, and the caller counts the word as not taking the answer. Ignore Accents: U+0300 to U+036F taken
    -- out of the NFD form.
    select case when p_rules->'ignore_accents' = 'true'::jsonb
                then regexp_replace(normalize(c.s, nfd) collate "C", '[' || chr(768) || '-' || chr(879) || ']', '', 'g')
                else c.s end
      from (select case when p_rules->'ignore_caps' is distinct from 'true'::jsonb then b.s
                        when strpos(b.s, chr(931)) > 0 then null
                        else lower(replace(b.s, chr(304), 'i' || chr(775)) collate pg_c_utf8) end as s
              from (select case when p_rules->'ignore_spaces' = 'true'::jsonb
                                then btrim(regexp_replace(a.s collate "C",
                                               '[' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160)
                                                   || chr(5760) || chr(8192) || '-' || chr(8202) || chr(8232) || chr(8233)
                                                   || chr(8239) || chr(8287) || chr(12288) || chr(65279) || ']+', ' ', 'g'), ' ')
                                else a.s end as s
                      from (select normalize(p_text, nfc) as s) a) b) c;
$function$;

create or replace function fv_private.quiz_short_waits(p_answer jsonb, p_key_answer jsonb, p_accepted jsonb, p_rules jsonb)
 returns boolean
 language plpgsql
 immutable
as $function$
declare
    _mine text;
    _w    jsonb;
begin
    -- 2026120805: whether a sent Short Answer waits To Assess, as shared/calc.js's _quizMarkAnswer marks one with no
    -- override and no points given (the caller checks those, and that Other Answers is not Wrong): no key answer and
    -- no answer counted as right is the answer exactly, or spelled as it is (quiz_spelled). Where quiz_spelled cannot
    -- be sure (null), that word does not take it: the answer waits. With no key, it waits. The answer is spelled once,
    -- and the words are read until one takes it.
    if jsonb_typeof(p_answer) is distinct from 'string' then
        return true;
    end if;
    _mine := fv_private.quiz_spelled(p_answer #>> '{}', p_rules);
    for _w in
        select w.e
          from jsonb_array_elements(case when jsonb_typeof(p_key_answer) = 'array' then p_key_answer
                                         else jsonb_build_array(p_key_answer) end) w(e)
        union all
        select w.e
          from jsonb_array_elements(case when jsonb_typeof(p_accepted) = 'array' then p_accepted else '[]'::jsonb end) x(e)
         cross join lateral jsonb_array_elements(case when jsonb_typeof(x.e) = 'array' then x.e
                                                      else jsonb_build_array(x.e) end) w(e)
    loop
        if jsonb_typeof(_w) = 'string'
           and ((_w #>> '{}') collate "C" = (p_answer #>> '{}') collate "C"
                or coalesce(fv_private.quiz_spelled(_w #>> '{}', p_rules) collate "C" = _mine collate "C", false)) then
            return false;
        end if;
    end loop;
    return true;
end;
$function$;

create or replace function fv_private.quiz_on_paper(p double precision)
 returns numeric
 language plpgsql
 immutable strict
as $function$
declare
    _bits bigint;
    _e    int;
    _m    numeric;
    _v    numeric;
    _s    text;
    _p    int;
begin
    -- 2026120805: shared/calc.js's _onPaper for a number at or above 0, Number(x.toPrecision(12)): the double's exact
    -- value rounded to 12 significant digits, a half rounding up, as JavaScript rounds it. The exact value is read
    -- from the double's bits (a cast to numeric keeps only 15 digits, and a second rounding could differ). Two
    -- results compare as the doubles they print would: 12-digit decimals are each their own double.
    if p = 0 then
        return 0;
    end if;
    _bits := ('x' || encode(float8send(abs(p)), 'hex'))::bit(64)::bigint;
    _e := ((_bits >> 52) & 2047)::int;
    _m := (_bits & 4503599627370495)::numeric;
    if _e = 0 then
        _e := -1074;
    else
        _m := _m + 4503599627370496;
        _e := _e - 1075;
    end if;
    _v := case when _e >= 0 then _m * power(2::numeric, _e)
               else _m * power(5::numeric, -_e) * ('1e' || _e::text)::numeric end;
    _s := _v::text;
    if _v >= 1 then
        _p := length(split_part(_s, '.', 1)) - 1;
    else
        _p := -(length(split_part(_s, '.', 2)) - length(ltrim(split_part(_s, '.', 2), '0'))) - 1;
    end if;
    return round(_v, 11 - _p);
end;
$function$;

create or replace function fv_private.quiz_number_unit(p_unit text)
 returns text
 language sql
 immutable
as $function$
    -- 2026120805: shared/quiz-number.js's quizNumberUnit, a unit as it is compared: NFC, lowered as toLowerCase does
    -- (under pg_c_utf8, capital I with a dot first made i and a dot above), every one of JavaScript's white space
    -- characters taken out, then one closing full stop. With a capital sigma (lowered by context in JavaScript) it
    -- gives null: the caller cannot be sure, and counts the units as different.
    select case when right(b.s, 1) = '.' then left(b.s, -1) else b.s end
      from (select case when strpos(a.s, chr(931)) > 0 then null
                        else regexp_replace(lower(replace(a.s, chr(304), 'i' || chr(775)) collate pg_c_utf8) collate "C",
                                            '[' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160)
                                                || chr(5760) || chr(8192) || '-' || chr(8202) || chr(8232) || chr(8233)
                                                || chr(8239) || chr(8287) || chr(12288) || chr(65279) || ']', '', 'g') end as s
              from (select normalize(coalesce(p_unit, ''), nfc) as s) a) b;
$function$;

create or replace function fv_private.quiz_number_read(p_answer jsonb, p_body jsonb, out value double precision, out unit text)
 language plpgsql
 immutable
as $function$
declare
    _ws    text := chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(5760) || chr(8192)
                   || chr(8193) || chr(8194) || chr(8195) || chr(8196) || chr(8197) || chr(8198) || chr(8199) || chr(8200)
                   || chr(8201) || chr(8202) || chr(8232) || chr(8233) || chr(8239) || chr(8287) || chr(12288) || chr(65279);
    _trim  text := chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239);
    _lt    text := chr(10) || chr(13) || chr(8232) || chr(8233);
    _n     numeric;
    _t     text;
    _m     text[];
    _sign  text;
    _rest  text;
    _frac  boolean := true;
    _whole double precision := 0;
    _top   double precision;
    _under double precision;
    _size  double precision;
begin
    -- 2026120805: shared/quiz-number.js's quizNumberRead, for the class bundle: a number answer as it is, or text
    -- typed as a number with the unit after it; value and unit null when it is not one the question takes. The text
    -- is trimmed as quizAnswerText trims it; then, as JavaScript's pattern tries them in turn, a mixed number, a
    -- fraction, a decimal (point or comma), each with what follows on the same line as the unit, trimmed of
    -- JavaScript's white space. Digits are 0 to 9 only; every number is a double, read and added as JavaScript does.
    -- A stored number no double holds never stops the read: one too small for a double reads as 0, as JavaScript
    -- reads it; one past 10^300 reads as no number (in JavaScript it could not be near any key or answer either).
    if jsonb_typeof(p_answer) = 'number' then
        _n := (p_answer #>> '{}')::numeric;
        if abs(_n) > 1e300 then
            return;
        end if;
        value := case when abs(_n) < 2.4703282292062328e-324 then 0 else _n::double precision end;
        unit := '';
        return;
    end if;
    if jsonb_typeof(p_answer) is distinct from 'string' then
        return;
    end if;
    _t := btrim(p_answer #>> '{}', _trim) collate "C";
    if char_length(_t) > 100 then
        return;
    end if;
    _m := regexp_match(_t, '^([-+]?)[' || _ws || ']*([0-9]+)[' || _ws || ']+([0-9]+)/([0-9]+)([^' || _lt || ']*)$');
    if _m is not null then
        _sign := _m[1]; _whole := _m[2]::double precision; _top := _m[3]::double precision;
        _under := _m[4]::double precision; _rest := _m[5];
    else
        _m := regexp_match(_t, '^([-+]?)[' || _ws || ']*([0-9]+)/([0-9]+)([^' || _lt || ']*)$');
        if _m is not null then
            _sign := _m[1]; _top := _m[2]::double precision; _under := _m[3]::double precision; _rest := _m[4];
        else
            _m := regexp_match(_t, '^([-+]?)[' || _ws || ']*([0-9]+(?:[.,][0-9]*)?|[.,][0-9]+)([^' || _lt || ']*)$');
            if _m is null then
                return;
            end if;
            _frac := false;
            _sign := _m[1]; _size := replace(_m[2], ',', '.')::double precision; _rest := _m[3];
        end if;
    end if;
    _rest := btrim(_rest, _ws);
    if (_frac and p_body->'fractions' is distinct from 'true'::jsonb)
       or (_rest <> '' and not (coalesce(jsonb_typeof(p_body->'unit') = 'string' and p_body->>'unit' <> '', false)
                                or p_body->'unit_hidden' = 'true'::jsonb))
       or _rest ~ '^[0-9/.,]' then
        return;
    end if;
    if _frac then
        if _under = 0 then
            return;
        end if;
        _size := _whole + _top / _under;
    end if;
    if _sign = '-' then
        _size := -_size;
    end if;
    if _size in ('infinity', '-infinity') or abs(_size) > 1e12 then
        return;
    end if;
    value := _size;
    unit := _rest;
end;
$function$;

create or replace function fv_private.quiz_number_waits(p_answer jsonb, p_body jsonb, p_key_answer jsonb, p_tolerance numeric,
                                                        p_accepted jsonb, p_rules jsonb)
 returns boolean
 language plpgsql
 immutable
as $function$
declare
    _value double precision;
    _unit  text;
    _mine  text;
    _want  text;
    _x     jsonb;
    _w     record;
begin
    -- 2026120805: whether a sent Number With a Unit answer waits To Assess, as shared/calc.js's quizNumberResult marks
    -- one with no override and no points given (the caller checks those): Unit Required with Missing Unit To Assess;
    -- the answer a number the question takes; its unit not the question's; its number the key's within the tolerance,
    -- on paper; and no answer counted as right with the same number and unit. The cheap tests go first. Where a unit
    -- cannot be compared for sure (quiz_number_unit gives null) the units count as different: the answer waits, and
    -- the student is named.
    if not coalesce(jsonb_typeof(p_body->'unit') = 'string' and p_body->>'unit' <> ''
                    and p_rules->'unit_required' = 'true'::jsonb and p_rules->'missing_unit' = '"assess"'::jsonb
                    and jsonb_typeof(p_key_answer) = 'number', false) then
        return false;
    end if;
    select r.value, r.unit into _value, _unit from fv_private.quiz_number_read(p_answer, p_body) r;
    if _value is null then
        return false;
    end if;
    _mine := fv_private.quiz_number_unit(_unit);
    _want := fv_private.quiz_number_unit(p_body->>'unit');
    if _mine is not null and _want is not null and _mine collate "C" = _want collate "C" then
        return false;
    end if;
    if fv_private.quiz_on_paper(abs(_value - (p_key_answer #>> '{}')::double precision))
       > fv_private.quiz_on_paper(case when p_tolerance >= 1e-300 and p_tolerance <= 1e12 then p_tolerance::double precision else 0 end) then
        return false;
    end if;
    for _x in select e from jsonb_array_elements(case when jsonb_typeof(p_accepted) = 'array' then p_accepted else '[]'::jsonb end) a(e)
    loop
        select r.value, r.unit into _w from fv_private.quiz_number_read(_x, p_body) r;
        if _w.value = _value and coalesce(fv_private.quiz_number_unit(_w.unit) collate "C" = _mine collate "C", false) then
            return false;
        end if;
    end loop;
    return true;
end;
$function$;

create or replace function fv_private.quiz_key_touch()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
    -- 2026120805: a key's answer, Within, accepted answers or rules changed in value: the class's version moves, so
    -- every device reads get_class_bundle's quiz_assessing again (an answer the key now takes, or no longer takes).
    -- The class's lock comes with it; save_quiz and set_quiz_accepted hold it already, taken before this row.
    perform public._touch_course_sync_cursor(a.course_id, 'gradebook')
       from public.quiz_question q join public.assessment a on a.id = q.assessment_id
      where q.id = new.question_id;
    return null;
end;
$function$;

revoke all on function fv_private.quiz_unit_hidden(uuid) from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_spelled(text,jsonb) from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb) from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_key_touch() from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_on_paper(double precision) from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_number_unit(text) from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_number_read(jsonb,jsonb) from public, anon, authenticated, service_role;
revoke all on function fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb) from public, anon, authenticated, service_role;

drop trigger if exists course_sync_cursor_quiz_key_gradebook on public.quiz_key;
create trigger course_sync_cursor_quiz_key_gradebook
    after update of answer, tolerance, accepted, rules on public.quiz_key
    for each row
    when (old.answer is distinct from new.answer or old.tolerance is distinct from new.tolerance
          or old.accepted is distinct from new.accepted or old.rules is distinct from new.rules)
    execute function fv_private.quiz_key_touch();
-- A question's unit or Fractions changed in value moves the class's version too (quiz_number_waits reads them), as
-- 2026120507's trigger does for its points; save_quiz, the only writer of a question's body, holds the class's lock.
drop trigger if exists course_sync_cursor_quiz_question_body_gradebook on public.quiz_question;
create trigger course_sync_cursor_quiz_question_body_gradebook
    after update of body on public.quiz_question
    for each row
    when (old.body->'unit' is distinct from new.body->'unit' or old.body->'fractions' is distinct from new.body->'fractions')
    execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'assessment');

-- == 3. The two student-page functions, whole ==
create or replace function student_submit._quiz_new_order(p_assessment_id uuid)
 returns jsonb
 language sql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- Every active question, shuffled when the quiz says so, else in position order, a passage's questions together
    -- in their order; each choice question's choices, shuffled when the quiz says so, else in the teacher's order. A
    -- matching question's matches and an ordering question's items are always shuffled (in the teacher's order the
    -- matches may line up with their items, and the items are the right order). seed mixes what a question added
    -- later brings (_quiz_questions). Made once, when a try starts.
    -- 2026120805: one draw a block (a passage's questions, or a question under none), drawn once in the grouped
    -- select, so a passage is placed as a single question is; it took the highest of its questions' draws before, and
    -- came late. Blocks by their draw, then by their first question's place; within one, by place.
    select jsonb_build_object(
        'seed', gen_random_uuid(),
        'questions', coalesce((select jsonb_agg(u.id order by b.r, b.first, u.t)
                                 from (select min(y.position) as first,
                                              array_agg(y.id order by y.position, y.id) as ids,
                                              case when z.shuffle_questions then random() end as r
                                         from quiz_question y
                                        where y.assessment_id = z.assessment_id and y.archived_at is null
                                        group by coalesce(y.passage_id, y.id)) b
                                cross join lateral unnest(b.ids) with ordinality u(id, t)), '[]'::jsonb),
        -- 2026120805: an ordering question never starts in the right order (its items are saved in that order): a
        -- draw that comes out so is drawn again, up to twelve draws, so every other order is as likely as the next.
        -- Two items, the one other order; twelve right orders running (1 in 4,096 with two items, none seen with
        -- more) are moved on by one, the first item last.
        'choices', coalesce((select jsonb_object_agg(x.id::text,
                                        case when x.kind = 'order' and s.ids = s.keyed and jsonb_array_length(s.ids) > 1
                                             then (s.ids - 0) || jsonb_build_array(s.ids->0) else s.ids end)
                               from quiz_question x
                              cross join lateral (
                                    select d.ids, k.keyed
                                      from (select jsonb_agg(e->'id' order by t) as keyed
                                              from jsonb_array_elements(x.choices) with ordinality c(e, t)) k
                                     cross join generate_series(1, case when x.kind = 'order' then 12 else 1 end) g(n)
                                     cross join lateral (
                                           select jsonb_agg(e->'id' order by case when z.shuffle_choices or x.kind <> 'choice'
                                                                                  then random() + 0 * g.n end, t) as ids
                                             from jsonb_array_elements(x.choices) with ordinality c(e, t)) d
                                     order by (x.kind = 'order' and d.ids = k.keyed), g.n
                                     limit 1) s
                              where x.assessment_id = z.assessment_id and x.archived_at is null
                                and x.kind in ('choice', 'match', 'order')), '{}'::jsonb))
      from quiz z where z.assessment_id = p_assessment_id;
$function$;

create or replace function student_submit._quiz_questions(p_assessment_id uuid, p_order jsonb)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The active questions in this order: those it names, as it names them, then any added since, by position; then
    -- (2026120805) a passage's questions together where the first of them is, the rest in that order, as the student's
    -- page shows them (quizKeepPassages, shared/quiz-try-rules.js): a question added under a passage after the try
    -- started comes under its passage, not last. A try whose passages are together already is listed as it was.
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
    listed as (select q.*, row_number() over (order by q.n nulls last, q.position, q.id) as at from q),
    grouped as (select l.*, min(l.at) over (partition by coalesce(l.passage_id, l.id)) as block from listed l),
    k as (select g.*, row_number() over (order by g.block, g.at) as num from grouped g)
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', k.id, 'number', k.num, 'kind', k.kind, 'prompt', k.prompt, 'points', k.points, 'multiple', k.multiple,
               -- 2026120506: what the kind shows the student (no key data), and the passage it sits under.
               -- 2026120805: with Unit Required the unit is the student's to type: not sent, and unit_hidden says so.
               'body', case when k.kind = 'number' and k.body ? 'unit' and fv_private.quiz_unit_hidden(k.id)
                            then (k.body - 'unit') || jsonb_build_object('unit_hidden', true)
                            else k.body end,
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
                           drawn as (select c.h, row_number() over (order by c.h collate "C") as r from c where c.n is not null),
                           o as (select jsonb_agg(jsonb_build_object('id', c.e->'id', 'text', c.e->'text')
                                                  order by case when k.kind in ('match', 'order') then coalesce(d.h, c.h) end collate "C",
                                                           c.n nulls last, c.t) as a,
                                        jsonb_agg(c.e->'id' order by case when k.kind in ('match', 'order') then coalesce(d.h, c.h) end collate "C",
                                                                     c.n nulls last, c.t) as got,
                                        jsonb_agg(c.e->'id' order by c.t) as keyed,
                                        bool_and(c.n is null) as unnamed
                                   from c left join named m on m.t = c.t left join drawn d on d.r = m.r),
                           -- 2026120805: an ordering question the try's order names none of (added whole since the try
                           -- started) never shows in the right order either: mixed so, it is mixed again by the seed
                           -- followed by #1, #2 ... #11, the first that is not the right order, as quizTryChoices does;
                           -- twelve right orders running are moved on by one. One the order names keeps the try's order.
                           again as (select g.n,
                                            jsonb_agg(jsonb_build_object('id', c.e->'id', 'text', c.e->'text')
                                                      order by md5(coalesce(p_order->>'seed', p_order::text) || '#' || g.n::text
                                                                   || (c.e->>'id')) collate "C", c.t) as a,
                                            jsonb_agg(c.e->'id' order by md5(coalesce(p_order->>'seed', p_order::text) || '#'
                                                                             || g.n::text || (c.e->>'id')) collate "C", c.t) as got
                                       from generate_series(1, 11) g(n) cross join c
                                      where k.kind = 'order'
                                      group by g.n)
                           select case when not (k.kind = 'order' and o.unnamed and o.got = o.keyed and jsonb_array_length(o.a) > 1)
                                       then o.a
                                       else coalesce((select x.a from again x where x.got <> o.keyed order by x.n limit 1),
                                                     (o.a - 0) || jsonb_build_array(o.a->0)) end
                             from o))
               order by k.num), '[]'::jsonb)
      from k;
$function$;

-- == 4. The two teacher functions, one exact edit each ==
-- Each edit's text must be found exactly once in the live definition, or the file stops and nothing is changed. An
-- edit already as this file leaves it (a second run) is skipped. create or replace keeps each owner and grants.
do $patch$
declare
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public.get_class_bundle(uuid,bigint)',
          $a$                                  and not exists (select 1 from public.score sc where sc.enrollment_id = t.enrollment_id
                                                     and sc.assessment_id = asm.id and sc.status in ('NS', 'EXC'))) w)$a$,
          $a$                                  and not exists (select 1 from public.score sc where sc.enrollment_id = t.enrollment_id
                                                     and sc.assessment_id = asm.id and sc.status in ('NS', 'EXC'))
                               -- 2026120805: and a Short Answer the key does not take, its Other Answers To Assess, and
                               -- a Number With a Unit typed without the unit Unit Required asks for, Missing Unit To
                               -- Assess, as shared/calc.js marks them. Every student is read, whatever their grade's
                               -- state: a grade made a draft later on this device moves the class's version as the
                               -- device's own echo, so a list that left out students without a draft would stay wrong
                               -- until another device's change. Each student's answers are read only until one waits,
                               -- the key's rules before the answer.
                               union
                               select enr.ix
                                 from enr
                                where asm.score_mode is distinct from 'complete'
                                  and not exists (select 1 from public.score sc where sc.enrollment_id = enr.id
                                                     and sc.assessment_id = asm.id and sc.status in ('NS', 'EXC'))
                                  and exists (
                                      select 1
                                        from public.quiz_attempt t
                                        join public.quiz_answer an on an.attempt_id = t.id
                                        join public.quiz_question q on q.id = an.question_id and q.assessment_id = asm.id
                                        left join public.quiz_key k on k.question_id = q.id
                                        left join public.quiz_review v on v.attempt_id = t.id and v.question_id = q.id
                                       where t.enrollment_id = enr.id and t.assessment_id = asm.id and t.sent_at is not null
                                         and q.kind in ('short', 'number') and q.archived_at is null and q.for_everyone is null
                                         and an.given_points is null and v.reason is null
                                         and ((q.kind = 'short' and (k.rules->'others') is distinct from '"wrong"'::jsonb
                                               and fv_private.quiz_short_waits(an.answer, k.answer, k.accepted, k.rules))
                                              or (q.kind = 'number' and k.rules->'unit_required' = 'true'::jsonb
                                                  and k.rules->'missing_unit' = '"assess"'::jsonb
                                                  and fv_private.quiz_number_waits(an.answer, q.body, k.answer, k.tolerance,
                                                                                   k.accepted, k.rules)))
                                      -- Kept a subquery a student at a time, so it stops at the first answer that waits.
                                      offset 0)) w)$a$],
    array['public.set_quiz_accepted(uuid,jsonb,boolean,uuid)',
          $a$    perform 1 from quiz where assessment_id = _q.assessment_id for key share;
$a$,
          $a$    perform 1 from quiz where assessment_id = _q.assessment_id for key share;
    -- 2026120805: the class's lock before the key's row: a change to the accepted answers moves the class's version
    -- (fv_private.quiz_key_touch), which takes it, and no quiz writer takes it after a row.
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = _q.assessment_id));
$a$]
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

-- == 5. The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('student_submit._quiz_questions(uuid,jsonb)', 'ecd2deb4726f41d8c61b8587f1e221fc'),
            ('student_submit._quiz_new_order(uuid)', '228c204183510957587d892752c0a4c5'),
            ('public.get_class_bundle(uuid,bigint)', 'f1a9e13f5b152e62feeda5f5fb3d934b'),
            ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'cd248a5baed76c86c268ff175f083533'),
            ('fv_private.quiz_unit_hidden(uuid)', 'ebe8b3bbe6ceffda94fe2ac1c5a140b3'),
            ('fv_private.quiz_spelled(text,jsonb)', 'ddfffc6748b06e74cef65b1df48b204b'),
            ('fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb)', '93318727292749165377bfeb14057068'),
            ('fv_private.quiz_on_paper(double precision)', '8add8efde6dbeb0137c88c6ce827f867'),
            ('fv_private.quiz_number_unit(text)', '4622e176234fdf37d7fa6cf6af8d1465'),
            ('fv_private.quiz_number_read(jsonb,jsonb)', 'f9654342018cfbbb21d237dcdfe9c302'),
            ('fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb)', 'bf8edcd224c3ff953b0a4e79543d90f7'),
            ('fv_private.quiz_key_touch()', '12378a8998248f5509d246ab46560d8a')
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
    if exists (select 1 from unnest(array['fv_private.quiz_unit_hidden(uuid)', 'fv_private.quiz_spelled(text,jsonb)',
                                          'fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb)', 'fv_private.quiz_key_touch()',
                                          'fv_private.quiz_on_paper(double precision)', 'fv_private.quiz_number_unit(text)',
                                          'fv_private.quiz_number_read(jsonb,jsonb)', 'fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb)',
                                          'student_submit._quiz_questions(uuid,jsonb)', 'student_submit._quiz_new_order(uuid)']) f(fn)
                where has_function_privilege('authenticated', f.fn, 'execute')
                   or has_function_privilege('service_role', f.fn, 'execute')) then
        _bad := _bad || 'grant: a helper may be run by a teacher or the service role'::text;
    end if;
    if not has_function_privilege('authenticated', 'public.get_class_bundle(uuid,bigint)', 'execute')
       or not has_function_privilege('authenticated', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'execute') then
        _bad := _bad || 'grant: a teacher may not run get_class_bundle or set_quiz_accepted'::text;
    end if;
    if (select count(*) from pg_trigger t
         where t.tgrelid = 'public.quiz_key'::regclass and not t.tgisinternal and t.tgenabled = 'O'
           and t.tgname = 'course_sync_cursor_quiz_key_gradebook'
           and t.tgfoid = 'fv_private.quiz_key_touch()'::regprocedure) <> 1 then
        _bad := _bad || 'the trigger on quiz_key is not there as written'::text;
    end if;
    if (select count(*) from pg_trigger t
         where t.tgrelid = 'public.quiz_question'::regclass and not t.tgisinternal and t.tgenabled = 'O'
           and t.tgname = 'course_sync_cursor_quiz_question_body_gradebook'
           and t.tgfoid = 'public._touch_course_sync_cursor_from_trigger()'::regprocedure) <> 1 then
        _bad := _bad || 'the trigger on quiz_question''s body is not there as written'::text;
    end if;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'student_submit' and p.proname <> 'quiz_result' and p.prokind in ('f', 'p')
                  and strpos(pg_get_functiondef(p.oid), 'quiz_key') > 0) then
        _bad := _bad || 'a student_submit function other than quiz_result names the key'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
