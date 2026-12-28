-- Answering a quiz, sending it, and fixing what was not right once it is back.

-- An answer as it is kept: words with nothing at either end, and one a page could give for the question. Null: it isn't one.
create function fv.quiz_answer(p fv.question, p_answer jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select case
        when p.kind = 'choice' then (
            select jsonb_agg(r order by r #>> '{}' collate "C") from jsonb_array_elements(case when jsonb_typeof(p_answer) = 'array' then p_answer end) r
            having count(*) between 1 and case when p.is_multiple then 20 else 1 end and count(distinct r) = count(*)
               and bool_and(r in (select c->'id' from jsonb_array_elements(p.choices) c)))
        when p.kind = 'true_false' then case when jsonb_typeof(p_answer) = 'boolean' then p_answer end
        when p.kind = 'number' and jsonb_typeof(p_answer) = 'number' then case when abs((p_answer #>> '{}')::numeric) <= 1e12 then p_answer end
        when p.kind = 'text' or p.kind = 'short' or p.kind = 'number' and (p.body ? 'unit' or p.body ? 'fractions') then (
            select to_jsonb(s) from btrim(p_answer #>> '{}', w.edges) s
             where jsonb_typeof(p_answer) = 'string' and char_length(s) between 1 and case p.kind when 'text' then 5000 when 'short' then 200 else 100 end)
        when p.kind in ('blanks', 'match') and jsonb_typeof(p_answer) = 'object' then (
            select jsonb_object_agg(r.key, r.v) filter (where r.v <> '""')
              from (select e.key, case when p.kind = 'match' then e.value else to_jsonb(btrim(e.value #>> '{}', w.edges)) end as v,
                           exists (select 1 from jsonb_array_elements(p.body->case p.kind when 'match' then 'items' else 'parts' end) x where x->>'id' = e.key)
                           and case when p.kind = 'match' then e.value in (select c->'id' from jsonb_array_elements(p.choices) c)
                                    else jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') <= 200 end as fits
                      from jsonb_each(p_answer) e) r having bool_and(r.fits))
        when p.kind = 'order' and jsonb_typeof(p_answer) = 'array' then (
            select p_answer from jsonb_array_elements(p_answer) r
            having count(*) = jsonb_array_length(p.choices) and count(distinct r) = count(*)
               and bool_and(r in (select c->'id' from jsonb_array_elements(p.choices) c)))
    end
      -- What a keyboard may leave at either end: white space, and the spaces a French one puts before punctuation.
      from (select chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239) as edges) w
$$;

-- The try this student may write in now, or why not: { error }.
create function fv.try_to_write(p_visit fv.visit, p_work uuid) returns table (error text, t fv.try, a fv.assessment)
language plpgsql set search_path = '' as $$
declare
    _w jsonb;
begin
    select * into a from fv.listed(p_visit, p_work);
    _w := fv.quiz_window(a, p_visit.student, p_visit.today);
    if _w is not null then
        select * into t from fv.open_try(p_visit.student, a.id);
        perform 1 from fv.try x where x.id = t.id for update;
        select * into t from fv.try x where x.id = t.id and x.sent_at is null;
    end if;
    error := case when _w is null then 'not_found'
                  when t.asked is null then case when exists (select 1 from fv.last_try(p_visit.student, a.id)) then 'sent' else 'not_found' end
                  when not t.is_reopened and _w->>'open' <> 'true' then 'quiz_closed' end;
    return next;
end;
$$;

create function student_submit.quiz_save(p_session text, p_student uuid, p_work uuid, p_question uuid, p_answer jsonb, p_address text,
                                         p_version integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v      fv.visit := fv.visit_of(p_session, p_student);
    _on     record;
    _q      fv.question;
    _t      fv.try;
    _answer jsonb;
    _first  integer;
    _no     jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _on from fv.try_to_write(_v, p_work);
    if _on.error is not null then return fv.no(_on.error); end if;
    _t := _on.t;
    select * into _q from fv.question where id = p_question and assessment_id = p_work and gone_at is null;
    if _q.id is null then return fv.no('not_found'); end if;
    if coalesce(p_answer, 'null') <> 'null' then
        _answer := fv.quiz_answer(_q, p_answer);
        if _answer is null then return fv.no('bad_answer', jsonb_build_object('question_id', _q.id)); end if;
    end if;
    _no := fv.card_may(_v.card, 'quiz', 600);
    if _no is not null then return _no; end if;
    -- The version the page showed it at, which can be no older than the first this try was shown.
    _first := least(coalesce((_t.shown->>_q.id::text)::integer, _q.version), _q.version);
    update fv.try
       set answers = case when _answer is null then answers - _q.id::text else answers || jsonb_build_object(_q.id, _answer) end,
           answered = answered || jsonb_build_object(_q.id, case when p_version between _first and _q.version then p_version else _q.version end)
     where id = _t.id returning * into _t;
    return jsonb_build_object('ok', true, 'question_id', _q.id, 'saved_at', clock_timestamp(), 'version', _q.version, 'changed', fv.try_changed(_t));
end;
$$;

create function student_submit.quiz_send(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v    fv.visit := fv.visit_of(p_session, p_student);
    _on   record;
    _t    fv.try;
    _c    fv.change;
    _left integer;
    _no   jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    perform fv.class_lock(_v.class);
    select * into _on from fv.try_to_write(_v, p_work);
    if _on.error is not null then return fv.no(_on.error); end if;
    _t := _on.t;
    _no := fv.card_may(_v.card, 'quiz', 600);
    if _no is not null then return _no; end if;
    _c := fv.student_change(_v);
    update fv.try set sent_at = _c.made_at, number = _c.number,
                      changed = array(select e::uuid from jsonb_array_elements_text(fv.try_changed(_t)) e)
     where id = _t.id returning * into _t;
    _left := fv.tries_left(p_student, _on.a);
    return jsonb_build_object('ok', true, 'try', _t.place, 'sent_at', _t.sent_at, 'tries_left', _left, 'can_try_again',
                              fv.quiz_window(_on.a, p_student, _v.today)->>'open' = 'true' and coalesce(_left > 0, true));
end;
$$;

-- Whether a classmate still has it to write, on a day of their own: until they have, no one is told what was right.
create function fv.is_still_written(p fv.assessment, p_today date) returns boolean
language sql stable set search_path = '' as $$
    select exists (
        select 1 from fv.mark_part m join fv.student s on s.id = m.student_id and s.gone_at is null
         cross join lateral (select fv.quiz_window(p, s.id, p_today) as w) w
          left join lateral fv.open_try(s.id, p.id) o on true
         where m.assessment_id = p.id and m.part = 'writeOn' and m.put is not null and not fv.is_withheld(s.id, p.id)
           and (o.is_reopened
                or not exists (select 1 from fv.mark_part q where q.student_id = s.id and q.assessment_id = p.id and q.part = 'quiz' and q.put is not null)
                   and (w.w->>'open' = 'true' or w.w->>'opens_on' is not null)
                   and (o.id is not null or coalesce(fv.tries_left(s.id, p) > 0, true))))
$$;

-- A returned quiz: the try that counted, how it was marked, and the teacher's notes to the student. Null: nothing is told of right and
-- wrong yet. It is when it was returned, and there is nothing they can still answer.
create function fv.quiz_back(p_visit fv.visit, p fv.assessment) returns jsonb
language sql stable set search_path = '' as $$
    select t->'put' || jsonb_build_object('notes', (
               select coalesce(jsonb_object_agg(n->>'question', n->'put'->'text'), '{}') from jsonb_array_elements(g.given) n where n->>'part' = 'remark'))
      from fv.mark_return g, jsonb_array_elements(g.given) t, lateral (select fv.quiz_window(p, p_visit.student, p_visit.today) as w) w
      left join lateral fv.open_try(p_visit.student, p.id) o on true
     where g.student_id = p_visit.student and g.assessment_id = p.id and t->>'part' = 'quiz'
       and fv.grade_given(p_visit.student, p)->>'grade' is not null
       and not coalesce(o.is_reopened or w.w->>'open' = 'true' and o.id is not null, false)
       and (w.w->>'open' <> 'true' or fv.tries_left(p_visit.student, p) = 0)
$$;

-- With Corrections on, the questions this student may try again: those marked wrong by the key alone, worth something. None once their
-- teacher has shown everyone the answers.
create function fv.quiz_fixable(p_student uuid, p fv.assessment, p_back jsonb) returns uuid[]
language sql stable set search_path = '' as $$
    select coalesce(array_agg(q.id), '{}') from fv.question q
     where q.assessment_id = p.id and q.gone_at is null and p.fixes_closed is null and q.kind in ('choice', 'true_false', 'number', 'short')
       and p_back->'questions'->q.id::text->>'result' = 'wrong' and q.points > 0 and q.for_everyone is null
       and not exists (select 1 from fv.mark_part m where m.student_id = p_student and m.try_id = (p_back->>'try')::uuid and m.question_id = q.id
                          and m.put is not null and (m.part = 'assessed' and m.put ? 'points' or m.part = 'review' and (
                              m.put->>'reason' <> 'answer' or (m.put->>'points')::numeric >= q.points)))
$$;

create function student_submit.quiz_result(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v        fv.visit := fv.visit_of(p_session, p_student);
    _a        fv.assessment;
    _back     jsonb;
    _t        fv.try;
    _shows    text;
    _fixable  uuid[];
    _is_wait  boolean;
    _is_right boolean;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _a from fv.listed(_v, p_work);
    if fv.quiz_window(_a, p_student, _v.today) is null then return fv.no('not_found'); end if;
    _back := fv.quiz_back(_v, _a);
    if _back is null then return '{"ok": true, "returned": false}'; end if;
    select * into _t from fv.try where id = (_back->>'try')::uuid;
    _shows := _a.quiz->>'shows';
    _is_wait := _shows <> 'grade' and fv.is_still_written(_a, _v.today);
    if _shows <> 'grade' and not _is_wait and _a.quiz->>'corrections' is not null then
        _fixable := fv.quiz_fixable(p_student, _a, _back);
    end if;
    -- Until their fixes are in, the right answers wait too.
    _is_right := _shows = 'answers' and not (_t.fixes = '{}' and coalesce(cardinality(_fixable), 0) > 0);
    return jsonb_build_object('ok', true, 'returned', true, 'shows', _shows)
        || case when _is_wait then '{"wait": true}' else '{}'::jsonb end
        || case when _fixable is not null then jsonb_build_object('corrections', jsonb_build_object(
               'back', case _a.quiz->>'corrections' when 'nothing' then 'none' else _a.quiz->>'corrections' end, 'sent', _t.fixes <> '{}', 'closed', _a.fixes_closed is not null)) else '{}' end
        || case when _a.quiz->>'showsTotal' = 'true'
                then jsonb_build_object('total', jsonb_build_object('earned', _back->'earned', 'possible', _back->'possible')) else '{}' end
        || case when _shows = 'grade' then '{}' else jsonb_build_object('questions', (
               select coalesce(jsonb_agg(e || jsonb_build_object('your_answer', _t.answers->(e->>'id'))
                                 || case when _is_wait then '{}' else fv.answer_told(e->>'id', _t, _back, _fixable, _is_right) end order by n), '[]')
                 from jsonb_array_elements(fv.quiz_questions(_a.id, _t.asked)) with ordinality x (e, n))) end;
end;
$$;

-- What a student is told of one of their answers. p_is_right: the right one, too.
create function fv.answer_told(p_question text, p fv.try, p_back jsonb, p_fixable uuid[], p_is_right boolean) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('result', p_back->'questions'->p_question->'result', 'note', p_back->'notes'->p_question)
        || case when p_fixable is not null then jsonb_build_object(
               'can_fix', p.fixes = '{}' and q.id = any (p_fixable), 'fix', (p.fixes->p_question) - 'at') else '{}' end
        || case when p_back->'questions'->p_question ? 'level' then jsonb_build_object('level', p_back->'questions'->p_question->'level') else '{}' end
        || case when p_is_right then case when p_back->'questions' ? p_question
                then jsonb_build_object('answer', q.answer->'answer', 'why', q.answer->'why', 'accepted', q.answer->'accepted')
                -- Added since, it was never marked.
                else '{"answer": null, "why": null, "accepted": null}' end else '{}' end
      from fv.question q where q.id::text = p_question
$$;

-- One go at each answer that wasn't right. p_fixes: [{ question_id, answer, why }].
create function student_submit.quiz_fix(p_session text, p_student uuid, p_work uuid, p_fixes jsonb, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v    fv.visit := fv.visit_of(p_session, p_student);
    _a    fv.assessment;
    _back jsonb;
    _t    fv.try;
    _can  uuid[];
    _each jsonb;
    _q    fv.question;
    _kept jsonb;
    _all  jsonb := '{}';
    _no   jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    perform fv.class_lock(_v.class);
    select * into _a from fv.listed(_v, p_work);
    if fv.quiz_window(_a, p_student, _v.today) is null then return fv.no('not_found'); end if;
    _back := fv.quiz_back(_v, _a);
    if _back is null or _a.quiz->>'shows' = 'grade' or _a.quiz->>'corrections' is null or fv.is_still_written(_a, _v.today) then
        return fv.no('not_fixable');
    end if;
    select * into _t from fv.try where id = (_back->>'try')::uuid for update;
    if _t.fixes <> '{}' then return jsonb_build_object('ok', true, 'sent_at', (select max(f->>'at') from jsonb_each(_t.fixes) x (k, f))); end if;
    if jsonb_typeof(p_fixes) is distinct from 'array' or jsonb_array_length(p_fixes) not between 1 and 100 then return fv.no('bad_fixes'); end if;
    _can := fv.quiz_fixable(p_student, _a, _back);
    for _each in select * from jsonb_array_elements(p_fixes) loop
        if jsonb_typeof(_each) <> 'object' or _each - array['question_id', 'answer', 'why'] <> '{}' or not _each ?& array['question_id', 'answer']
           or not pg_input_is_valid(_each->>'question_id', 'uuid') or coalesce(jsonb_typeof(_each->'why'), 'null') not in ('string', 'null')
           or char_length(btrim(_each->>'why')) > 500 then
            return fv.no('bad_fixes');
        end if;
        select * into _q from fv.question where id = (_each->>'question_id')::uuid and id = any (_can);
        if _q.id is null or _all ? _q.id::text then return fv.no('not_fixable'); end if;
        _kept := fv.quiz_answer(_q, _each->'answer');
        if _kept is null then return fv.no('bad_answer', jsonb_build_object('question_id', _q.id)); end if;
        _all := _all || jsonb_build_object(_q.id, jsonb_build_object('answer', _kept, 'why', nullif(btrim(_each->>'why'), ''), 'at', now()));
    end loop;
    _no := fv.card_may(_v.card, 'quiz', 600);
    if _no is not null then return _no; end if;
    update fv.try set fixes = _all, number = fv.class_turn(_v.class) where id = _t.id;
    return jsonb_build_object('ok', true, 'sent_at', now());
end;
$$;

grant execute on function student_submit.quiz_save(text, uuid, uuid, uuid, jsonb, text, integer), student_submit.quiz_send(text, uuid, uuid, text),
    student_submit.quiz_result(text, uuid, uuid, text), student_submit.quiz_fix(text, uuid, uuid, jsonb, text) to fv_student_submit;
