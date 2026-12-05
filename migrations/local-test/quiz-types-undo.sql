-- Undo for migrations/2026120506_quiz_types.sql (2026-12-05). Not applied anywhere but a throwaway database.
--
-- == Which lever: PART 0 first ==
-- PART 0 deletes nothing. PART 1 drops quiz_passage and the four columns, and refuses while anything they hold is kept.
--
-- == PART 0, the stop that deletes nothing (recommended) ==
-- Puts save_quiz and student_submit._quiz_new_order back word for word as live had them, reverses each edit to
-- quiz_json, _quiz_questions, quiz_save, mark_quiz_answer, set_quiz_accepted and list_quiz_tries (each then checked
-- against the md5 live had), and drops level_quiz_answer. Every function is then as before the file: a save of a quiz
-- with a question of a new kind is refused (bad_quiz), a student's answer to one is refused unless it is a string, and
-- the new columns are neither read nor written (a question that has them keeps them). The tables, the widened checks
-- and what teachers saved stay. Run PART 0 alone (from "PART 0 begins" to "PART 0 ends"). On a database without the
-- file it changes nothing; a second run changes nothing.
--
-- == PART 1, the full removal: the rest of this file ==
-- Only after an app that no longer offers the new types has been released. Needs PART 0 first, then drops
-- quiz_passage, quiz_question.body and passage_id, quiz_key.rules and quiz_answer.given_level, and narrows the kind and
-- choices checks back. It stops with nothing changed while any question of a new kind, any body, passage, rule or level
-- is kept: dropping them would lose what teachers wrote. Delete those questions in the app first, on purpose. It locks
-- the four tables (access exclusive, held to commit) before it counts; a save waits for it, or it gives up after five
-- seconds with nothing changed. On a database where the file was never applied it changes nothing; a second run
-- changes nothing.

-- PART 0 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
  -- function, the file's text (taken out), live's text (put back): the file's edits, reversed
  _edits text[][] := array[
    array['fv_private.quiz_json(uuid)',
          $a$'why', k.why, 'accepted', k.accepted, 'rules', k.rules)) as j$a$,
          $a$'why', k.why, 'accepted', k.accepted)) as j$a$],
    array['fv_private.quiz_json(uuid)',
          $a$        'archived', coalesce((select jsonb_agg(j order by archived_at, id) from q where archived_at is not null), '[]'::jsonb),
        -- 2026120506: the quiz's passages; a question names its own (passage_id).
        'passages', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'text', p.text) order by p.id)
                                from quiz_passage p where p.assessment_id = p_assessment_id), '[]'::jsonb));$a$,
          $a$        'archived', coalesce((select jsonb_agg(j order by archived_at, id) from q where archived_at is not null), '[]'::jsonb));$a$],
    array['student_submit._quiz_questions(uuid,jsonb)',
          $a$        select x.id, x.position, x.kind, x.prompt, x.points, x.multiple, x.choices, x.body, x.passage_id,$a$,
          $a$        select x.id, x.position, x.kind, x.prompt, x.points, x.multiple, x.choices,$a$],
    array['student_submit._quiz_questions(uuid,jsonb)',
          $a$'points', k.points, 'multiple', k.multiple,
               -- 2026120506: what the kind shows the student (no key data), and the passage it sits under.
               'body', k.body,
               'passage', (select jsonb_build_object('id', p.id, 'title', p.title, 'text', p.text) from quiz_passage p where p.id = k.passage_id),$a$,
          $a$'points', k.points, 'multiple', k.multiple,$a$],
    array['student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)',
          $a$        elsif _q.kind = 'number' then
            if jsonb_typeof(p_answer) = 'number' then
                if abs((p_answer #>> '{}')::numeric) <= 1e12 then
                    _a := p_answer;
                end if;
            -- 2026120506: as typed, a fraction or a unit with it, 1 to 100 characters (shared/calc.js reads it).
            elsif jsonb_typeof(p_answer) = 'string' then
                _a := to_jsonb(regexp_replace((p_answer #>> '{}') collate "C", '^[[:space:]]+|[[:space:]]+$', '', 'g'));
                if char_length(_a #>> '{}') not between 1 and 100 then
                    _a := null;
                end if;
            end if;
        -- 2026120506: a string for each blank in order, '' for one left empty, at least one filled.
        elsif _q.kind = 'blanks' then
            if jsonb_typeof(p_answer) = 'array'
               and jsonb_array_length(p_answer) = (select count(*) from jsonb_array_elements(_q.body->'parts') e where e = 'null'::jsonb)
               and not exists (select 1 from jsonb_array_elements(p_answer) r
                                where case when jsonb_typeof(r) <> 'string' then true else char_length(r #>> '{}') > 200 end)
               and exists (select 1 from jsonb_array_elements_text(p_answer) r where r <> '') then
                _a := p_answer;
            end if;
        -- 2026120506: one of the question's choices, or null, for each item in order, at least one chosen.
        elsif _q.kind = 'match' then
            if jsonb_typeof(p_answer) = 'array' and jsonb_array_length(p_answer) = jsonb_array_length(_q.body->'items')
               and not exists (select 1 from jsonb_array_elements(p_answer) r
                                where r <> 'null'::jsonb and not exists (select 1 from jsonb_array_elements(_q.choices) c where c->'id' = r))
               and exists (select 1 from jsonb_array_elements(p_answer) r where r <> 'null'::jsonb) then
                _a := p_answer;
            end if;
        -- 2026120506: every one of the question's items once, in the student's order.
        elsif _q.kind = 'order' then
            if jsonb_typeof(p_answer) = 'array' and jsonb_array_length(p_answer) = jsonb_array_length(_q.choices)
               and not exists (select 1 from jsonb_array_elements(p_answer) r
                                where not exists (select 1 from jsonb_array_elements(_q.choices) c where c->'id' = r))
               and (select count(distinct r) from jsonb_array_elements(p_answer) r) = jsonb_array_length(p_answer) then
                _a := p_answer;
            end if;$a$,
          $a$        elsif _q.kind = 'number' then
            if jsonb_typeof(p_answer) = 'number' then
                if abs((p_answer #>> '{}')::numeric) <= 1e12 then
                    _a := p_answer;
                end if;
            end if;$a$],
    array['student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)',
          $a$            if char_length(_a #>> '{}') not between 1 and (case when _q.kind = 'short' then 200 else 5000 end) then$a$,
          $a$            if char_length(_a #>> '{}') not between 1 and 5000 then$a$],
    array['student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)',
          $a$given_points = null, given_level = null, note = null$a$,
          $a$given_points = null, note = null$a$],
    array['public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)',
          $a$    -- 2026120506: a short answer or a number To Assess is given points by hand too.
    if _q.kind not in ('text', 'short', 'number') then
        raise exception 'not_text' using errcode = '22023', detail = 'Only a text, short answer or number answer is given points by hand.';$a$,
          $a$    if _q.kind <> 'text' then
        raise exception 'not_text' using errcode = '22023', detail = 'Only a text answer is given points by hand.';$a$],
    array['public.set_quiz_accepted(uuid,jsonb,boolean,uuid)',
          $a$    if _q.kind not in ('choice', 'true_false', 'number', 'short') then
        raise exception 'not_offered' using errcode = '22023', detail = 'Count As Right is on a choice, true or false, number or short answer question.';$a$,
          $a$    if _q.kind = 'text' then
        raise exception 'not_offered' using errcode = '22023', detail = 'A text answer is given points by hand.';$a$],
    array['public.set_quiz_accepted(uuid,jsonb,boolean,uuid)',
          $a$    -- 2026120506: a short answer as the student gave it; shared/calc.js compares it by the key's spelling rules.
    elsif _q.kind = 'short' then
        if jsonb_typeof(p_answer) is distinct from 'string' or char_length(p_answer #>> '{}') not between 1 and 200 then
            raise exception 'bad_answer' using errcode = '22023', detail = 'A short answer is 1 to 200 characters.';
        end if;
        _ans := p_answer;
    else
        if jsonb_typeof(p_answer) is distinct from 'number'$a$,
          $a$    else
        if jsonb_typeof(p_answer) is distinct from 'number'$a$],
    array['public.list_quiz_tries(uuid)',
          $a$'given_points', a.given_points, 'given_level', a.given_level, 'note', a.note)$a$,
          $a$'given_points', a.given_points, 'note', a.note)$a$]
  ];
  _f    record;
  _md5  text;
  _def  text;
  _hits int;
  i     int;
begin
  -- The two replaced whole: as the file left them, or as live had them (put back below).
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-whole
      ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7', '65a13e7bf577564c1d7f7ae75e458fb8'),
      ('student_submit._quiz_new_order(uuid)', '60094583822902bdafa8b0623942e9ef', '6e3cec59803547c2725216a8bfa53722')
      -- FINGERPRINTS-END
  ) as v(fn, before, after) loop
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
    if _md5 <> _f.before and _md5 <> _f.after then
      raise exception '% is neither live''s definition nor the file''s (md5 %). Nothing was changed.', _f.fn, _md5;
    end if;
  end loop;
  -- The six patched: as the file left them (put back), as live had them (left alone), or neither (stop).
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-replaced
      ('fv_private.quiz_json(uuid)', '1c8599062880527b4a8ad9abd4bb7b2b', 'dba6b553b4da4593c86be7f712101ea2'),
      ('student_submit._quiz_questions(uuid,jsonb)', '774274b707ad660b1d3f2d023edf13be', 'e96f9f0147195f42812415341e350c75'),
      ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '106de8942ce40ccc9d51c35d2e4e328a', '3150c9ad872ad8738ab281b89d092936'),
      ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '1222e55ae9915bc81c6194abb8b9050e', '820c0e796b988a98e6a4a1f4918c369e'),
      ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97', '7426c8fec6c37a4d7690b9cd66abfd92'),
      ('public.list_quiz_tries(uuid)', '78f60342e82639073b9a30eb9d9ab44e', 'f74c48af8efd2dc251bbd4b7d43d9a1e')
      -- FINGERPRINTS-END
  ) as v(fn, before, after) loop
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
    if _md5 <> _f.before and _md5 <> _f.after then
      raise exception '% is neither live''s definition nor the file''s (md5 %). Nothing was changed.', _f.fn, _md5;
    end if;
    if _md5 = _f.before then
      continue;
    end if;
    _def := pg_get_functiondef(_f.fn::regprocedure);
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] <> _f.fn then
        continue;
      end if;
      _hits := (length(_def) - length(replace(_def, _edits[i][2], ''))) / length(_edits[i][2]);
      if _hits <> 1 then
        raise exception '% has % matches for an edit of the file, expected 1. Nothing was changed.', _f.fn, _hits;
      end if;
      _def := replace(_def, _edits[i][2], _edits[i][3]);
    end loop;
    if md5(_def) <> _f.before then
      raise exception '% with the edits reversed is not live''s definition (md5 %). Nothing was changed.', _f.fn, md5(_def);
    end if;
    execute _def;
  end loop;
end
$stop$;

-- save_quiz and _quiz_new_order as live had them before the file.
CREATE OR REPLACE FUNCTION public.save_quiz(p_assessment_id uuid, p_quiz jsonb, p_idempotency_key uuid DEFAULT NULL::uuid)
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
    _q        jsonb;
    _k        jsonb;
    _n        int;
    _id       uuid;
    _bad      text;
    _choices  jsonb;
    _multiple boolean;
    _tag      uuid;
    _ans      jsonb;
    _tol      numeric;
    _why      text;
    _tags     uuid[];
    _keep     uuid[] := '{}';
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
    if (case when jsonb_typeof(p_quiz) <> 'object' then true
             else (select array_agg(k order by k collate "C") from jsonb_object_keys(p_quiz) k) is distinct from
                  array['accept_until', 'add_total', 'after_due', 'counts', 'questions', 'shows', 'shuffle_choices', 'shuffle_questions',
                        'tries', 'updated_at'] end) then
        _bad := 'The quiz must have exactly its settings, updated_at and questions.';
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

    for _q, _n in select v, o from jsonb_array_elements(p_quiz->'questions') with ordinality x(v, o) loop
        _bad := null; _id := null; _answered := false; _choices := null; _tag := null; _ans := null; _tol := null; _why := null;
        _k := _q->'key';
        if (case when jsonb_typeof(_q) <> 'object' then true
                 else _q - 'id' - 'kind' - 'prompt' - 'choices' - 'multiple' - 'points' - 'tag_id' - 'key' <> '{}'::jsonb
                      or not (_q ? 'kind' and _q ? 'prompt' and _q ? 'points' and _q ? 'tag_id' and _q ? 'key') end) then
            _bad := 'its fields';
        elsif jsonb_typeof(_q->'id') = 'string' and not pg_input_is_valid(_q->>'id', 'uuid') then
            _bad := 'its id';
        elsif coalesce(jsonb_typeof(_q->'id'), 'null') not in ('string', 'null') then
            _bad := 'its id';
        end if;
        if _bad is null and jsonb_typeof(_q->'id') = 'string' then
            _id := (_q->>'id')::uuid;
            select x.kind, x.multiple, x.choices, exists (select 1 from quiz_answer a where a.question_id = x.id)
              into _old_kind, _old_mult, _old_ch, _answered from quiz_question x where x.id = _id and x.assessment_id = p_assessment_id;
            if not found or _id = any(_keep) then
                _bad := 'its id is not a question of this quiz, or is there twice';
            end if;
        end if;
        _multiple := case when jsonb_typeof(_q->'multiple') = 'boolean' then (_q->>'multiple')::boolean else false end;
        if _bad is not null then
            null;
        elsif jsonb_typeof(_q->'kind') is distinct from 'string' or _q->>'kind' not in ('choice', 'true_false', 'number', 'text') then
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
        elsif _q->>'kind' = 'choice' then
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
            _bad := 'its choices (only on a choice question)';
        end if;
        -- The key.
        if _bad is null then
            if (case when jsonb_typeof(_k) is distinct from 'object' then true else _k - 'answer' - 'tolerance' - 'why' <> '{}'::jsonb end) then
                _bad := 'its answer key';
            elsif coalesce(jsonb_typeof(_k->'why'), 'null') not in ('string', 'null')
                  or char_length(regexp_replace((_k->>'why') collate "C", _ws, '', 'g')) > 500 then
                _bad := 'its why line (500 characters at most)';
            elsif coalesce(jsonb_typeof(_k->'tolerance'), 'null') <> 'null' and (_q->>'kind' <> 'number'
                  or jsonb_typeof(_k->'tolerance') <> 'number' or (_k->>'tolerance')::numeric not between 0 and 1e12) then
                _bad := 'its tolerance (0 to 10^12, on a number question only)';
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
            if (select array_agg(c->>'id' order by (c->>'id') collate "C") from jsonb_array_elements(_old_ch) c)
               is distinct from (select array_agg(c->>'id' order by (c->>'id') collate "C") from jsonb_array_elements(_choices) c) then
                raise exception 'choices_locked' using errcode = '22023',
                    detail = format('Question %s has answers, so a choice cannot be added or removed.', _n);
            end if;
        end if;
        if _id is null then
            insert into quiz_question (assessment_id, position, kind, prompt, choices, multiple, points, tag_id)
            values (p_assessment_id, _n, _q->>'kind', _prompt, _choices, _multiple, (_q->>'points')::numeric, _tag)
            returning id into _id;
        else
            update quiz_question set position = _n, kind = _q->>'kind', prompt = _prompt, choices = _choices,
                                     multiple = _multiple, points = (_q->>'points')::numeric, tag_id = _tag,
                                     archived_at = null, updated_at = now()
             where id = _id;
        end if;
        insert into quiz_key (question_id, answer, tolerance, why) values (_id, _ans, _tol, _why)
            on conflict (question_id) do update set answer = excluded.answer, tolerance = excluded.tolerance, why = excluded.why;
        _keep := _keep || _id;
    end loop;

    -- Left out: archived when an answer names it, else deleted with its key.
    update quiz_question q set archived_at = now(), position = null, updated_at = now()
     where q.assessment_id = p_assessment_id and q.archived_at is null and q.id <> all(_keep)
       and exists (select 1 from quiz_answer a where a.question_id = q.id);
    delete from quiz_question q where q.assessment_id = p_assessment_id and q.archived_at is null and q.id <> all(_keep);

    perform fv_idem_store(p_idempotency_key, 'save_quiz', '{"saved": true}'::jsonb);
    return fv_private.quiz_json(p_assessment_id);
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit._quiz_new_order(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    -- Every active question, shuffled when the quiz says so, else in position order; each choice question's
    -- choices, shuffled when the quiz says so, else in the teacher's order. Made once, when a try starts.
    select jsonb_build_object(
        'questions', coalesce((select jsonb_agg(x.id order by case when z.shuffle_questions then random() end, x.position, x.id)
                                 from quiz_question x where x.assessment_id = z.assessment_id and x.archived_at is null), '[]'::jsonb),
        'choices', coalesce((select jsonb_object_agg(x.id::text,
                                        (select jsonb_agg(e->'id' order by case when z.shuffle_choices then random() end, t)
                                           from jsonb_array_elements(x.choices) with ordinality c(e, t)))
                               from quiz_question x
                              where x.assessment_id = z.assessment_id and x.archived_at is null and x.kind = 'choice'), '{}'::jsonb))
      from quiz z where z.assessment_id = p_assessment_id;
$function$;

drop function if exists public.level_quiz_answer(uuid, uuid, integer, uuid);

do $check$
declare
  _f record;
begin
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-check
      ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
      ('student_submit._quiz_new_order(uuid)', '60094583822902bdafa8b0623942e9ef'),
      ('fv_private.quiz_json(uuid)', '1c8599062880527b4a8ad9abd4bb7b2b'),
      ('student_submit._quiz_questions(uuid,jsonb)', '774274b707ad660b1d3f2d023edf13be'),
      ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '106de8942ce40ccc9d51c35d2e4e328a'),
      ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '1222e55ae9915bc81c6194abb8b9050e'),
      ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97'),
      ('public.list_quiz_tries(uuid)', '78f60342e82639073b9a30eb9d9ab44e')
      -- FINGERPRINTS-END
  ) as v(fn, before) loop
    if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.before then
      raise exception '% is not live''s definition after the undo. Nothing was changed.', _f.fn;
    end if;
  end loop;
end
$check$;

notify pgrst, 'reload schema';
commit;
-- PART 0 ends

-- PART 1 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $remove$
declare
  _n   bigint;
  _f   record;
begin
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-after
      ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
      ('student_submit._quiz_new_order(uuid)', '60094583822902bdafa8b0623942e9ef'),
      ('fv_private.quiz_json(uuid)', '1c8599062880527b4a8ad9abd4bb7b2b'),
      ('student_submit._quiz_questions(uuid,jsonb)', '774274b707ad660b1d3f2d023edf13be'),
      ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '106de8942ce40ccc9d51c35d2e4e328a'),
      ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '1222e55ae9915bc81c6194abb8b9050e'),
      ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97'),
      ('public.list_quiz_tries(uuid)', '78f60342e82639073b9a30eb9d9ab44e')
      -- FINGERPRINTS-END
  ) as v(fn, before) loop
    if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.before then
      raise exception '% is not live''s definition before the file: run PART 0 first. Nothing was changed.', _f.fn;
    end if;
  end loop;
  if exists (select 1 from pg_proc where proname = 'level_quiz_answer') then
    raise exception 'level_quiz_answer is still there: run PART 0 first. Nothing was changed.';
  end if;
  if to_regclass('public.quiz_passage') is null then
    return;   -- never applied, or already removed
  end if;
  lock table public.quiz_question, public.quiz_key, public.quiz_answer, public.quiz_passage in access exclusive mode;
  select (select count(*) from public.quiz_question
           where kind in ('short', 'blanks', 'match', 'order') or body is not null or passage_id is not null)
       + (select count(*) from public.quiz_key where rules is not null)
       + (select count(*) from public.quiz_answer where given_level is not null)
       + (select count(*) from public.quiz_passage) into _n;
  if _n > 0 then
    raise exception '% questions, rules, levels or passages of the new types are kept; dropping them would lose them. Nothing was changed.', _n;
  end if;
  alter table public.quiz_question
      drop constraint quiz_question_passage_fkey,
      drop constraint quiz_question_body_check,
      drop constraint quiz_question_kind_check,
      add constraint quiz_question_kind_check check (kind in ('choice', 'true_false', 'number', 'text')),
      drop constraint quiz_question_choices_check,
      add constraint quiz_question_choices_check check ((kind = 'choice') = (choices is not null)
          and (choices is null or (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) between 2 and 20))),
      drop column body,
      drop column passage_id;
  alter table public.quiz_key drop constraint quiz_key_rules_check, drop column rules;
  alter table public.quiz_answer drop constraint quiz_answer_given_level_check, drop column given_level;
  drop table public.quiz_passage;
end
$remove$;

notify pgrst, 'reload schema';
commit;
-- PART 1 ends
