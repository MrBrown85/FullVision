-- Undo for migrations/2026120901_quiz_changed_while_writing.sql (2026-12-09). Not applied anywhere but a throwaway
-- database.
--
-- Deploy the student-submit edge function from before that pull request FIRST: the new one calls quiz_save with seven
-- arguments, which this takes away.
--
-- A fast stop, if a version moving is ever the trouble: part 2 alone (drop the four triggers), in its own
-- transaction. Versions then stop moving and a sent try keeps no list; nothing else changes and every answer saves as
-- before.
--
-- The whole undo puts student_submit.quiz_save back as live had it (six arguments, its grants: the service role, and
-- fv_student_submit where it exists), takes the file's edits out of student_submit.quiz, student_submit._quiz_questions
-- and public.list_quiz_tries, drops the four triggers, the seven functions and the four columns, and checks each function is live's again by md5.
-- It changes no grade and no answer: only the versions and lists the file kept go with their columns. On a database
-- where the file was never applied it changes nothing; a second run changes nothing. One transaction: all or nothing.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. Each function is live's, or the file's ==
do $guard$
declare
    _f    record;
    _md5  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'a4df6f6d689772ffa0a2e3e111aa7957', 'absent'),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '606955fa0f0010656eabbd8eb187c4c6', 'f45a35d6dd85b1b1c0261b377665365a'),
            ('public.list_quiz_tries(uuid)', '39e2c292575b577a47640efe4414a681', 'cbd3dd99631ef1edce26b9b70dbfc51d'),
            ('student_submit._quiz_questions(uuid,jsonb)', 'ecd2deb4726f41d8c61b8587f1e221fc', 'd6d95110d58e1bdabee736d4bb9e5457'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)', 'absent', 'a19e744cb9fc03bb26fb84a8ab6f71a2')
            -- FINGERPRINTS-END
        ) as v(fn, live, file)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live and _md5 <> _f.file then
            raise exception '% is neither live''s definition nor the file''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
        if _md5 <> 'absent' and (select proowner from pg_proc where oid = to_regprocedure(_f.fn)) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.fn, current_user;
        end if;
    end loop;
end
$guard$;

lock table public.quiz_passage, public.quiz_attempt, public.quiz_question, public.quiz_key, public.quiz_answer in access exclusive mode;

-- == 2. The triggers (the fast stop) ==
drop trigger if exists quiz_question_seen on public.quiz_question;
drop trigger if exists quiz_key_unit_seen on public.quiz_key;
drop trigger if exists quiz_passage_seen on public.quiz_passage;
drop trigger if exists quiz_attempt_sent on public.quiz_attempt;

-- == 3. quiz_save as live had it ==
do $save$
begin
    if to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)') is null then
        execute $def$
CREATE OR REPLACE FUNCTION student_submit.quiz_save(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_question_id uuid, p_answer jsonb, p_ip_hash text)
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
        insert into quiz_answer (attempt_id, question_id, assessment_id, answer, saved_at)
        values (_t.id, _q.id, p_assessment_id, _a, clock_timestamp())
        on conflict (attempt_id, question_id) do update
            set answer = excluded.answer, saved_at = excluded.saved_at, given_points = null, given_level = null, note = null
        returning saved_at into _at;
    end if;
    return jsonb_build_object('ok', true, 'question_id', _q.id, 'saved_at', _at);
end;
$function$;
$def$;
        revoke all on function student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text) from public, anon, authenticated;
        grant execute on function student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text) to service_role;
        if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
            execute 'grant execute on function student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text) to fv_student_submit';
        end if;
    end if;
end
$save$;
drop function if exists student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text, integer);

-- == 4. The file's edits taken out, one exact edit at a time ==
do $patch$
declare
  _edits text[][] := array[
    -- function, the file's text, live's text
    array['student_submit._quiz_questions(uuid,jsonb)',
          $a$               'body', fv_private.quiz_shown_body(k.id, k.kind, k.body),$a$,
          $a$               'body', case when k.kind = 'number' and k.body ? 'unit' and fv_private.quiz_unit_hidden(k.id)
                            then (k.body - 'unit') || jsonb_build_object('unit_hidden', true)
                            else k.body end,$a$],
    array['student_submit.quiz(text,uuid,uuid,text,boolean)',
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
    return jsonb_build_object($a$,
          $a$
    _left := case when (_w->>'tries')::int = 0 then null else greatest((_w->>'tries')::int - _ord, 0) end;
    return jsonb_build_object($a$],
    array['student_submit.quiz(text,uuid,uuid,text,boolean)',
          $a$                              where a.attempt_id = _t.id), '{}'::jsonb),
        -- 2026120901: each question's version, which the page sends back with an answer, and the questions this open
        -- try answered before the teacher's latest change to them (the student checks those again).
        'versions', case when _t.id is null then '{}'::jsonb
                         else coalesce((select jsonb_object_agg(x.id::text, x.version) from quiz_question x
                                         where x.assessment_id = p_assessment_id and x.archived_at is null), '{}'::jsonb) end,
        'changed', case when _t.id is not null and _t.sent_at is null then fv_private.quiz_try_changed(_t.id) else '[]'::jsonb end);$a$,
          $a$                              where a.attempt_id = _t.id), '{}'::jsonb));$a$],
    array['public.list_quiz_tries(uuid)',
          $a$'given_points', a.given_points, 'given_level', a.given_level, 'note', a.note,
                                                                          -- 2026120901: given before a change made while the try was open.
                                                                          'before_change', coalesce(t.changed_at_send ? a.question_id::text, false)) order by a.question_id)$a$,
          $a$'given_points', a.given_points, 'given_level', a.given_level, 'note', a.note) order by a.question_id)$a$]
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
    continue when position(_edits[i][2] in _new) = 0;   -- the file's text is not there: already live's
    _hits := (length(_new) - length(replace(_new, _edits[i][2], ''))) / length(_edits[i][2]);
    if _hits <> 1 then
      raise exception '% has % matches for the text to take out, expected 1. Nothing was changed.', _fn, _hits;
    end if;
    _new := replace(_new, _edits[i][2], _edits[i][3]);
  end loop;
  if _new <> _def then execute _new; end if;
end
$patch$;

-- == 5. The helpers and the columns ==
drop function if exists fv_private.quiz_question_seen();
drop function if exists fv_private.quiz_key_unit_seen();
drop function if exists fv_private.quiz_passage_seen();
drop function if exists fv_private.quiz_try_sent();
drop function if exists fv_private.quiz_try_changed(uuid);
drop function if exists fv_private.quiz_seen(text, jsonb, jsonb);
drop function if exists fv_private.quiz_shown_body(uuid, text, jsonb);
alter table public.quiz_answer drop column if exists version;
alter table public.quiz_attempt drop column if exists changed_at_send;
alter table public.quiz_attempt drop column if exists versions_shown;
alter table public.quiz_question drop column if exists version;

-- == 6. Live's, by md5 ==
do $final$
declare
    _f    record;
    _md5  text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'a4df6f6d689772ffa0a2e3e111aa7957'),
            ('student_submit.quiz(text,uuid,uuid,text,boolean)', '606955fa0f0010656eabbd8eb187c4c6'),
            ('public.list_quiz_tries(uuid)', '39e2c292575b577a47640efe4414a681'),
            ('student_submit._quiz_questions(uuid,jsonb)', 'ecd2deb4726f41d8c61b8587f1e221fc')
            -- FINGERPRINTS-END
        ) as v(fn, live)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live then
            raise exception '% is not live''s definition after the undo (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)') is not null
       or has_function_privilege('authenticated', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'execute')
       or not has_function_privilege('service_role', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'execute') then
        raise exception 'quiz_save is not as live had it, or not granted as live had it. Nothing was changed.';
    end if;
end
$final$;

commit;
