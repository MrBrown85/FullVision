-- A quiz as the student taking it sees it: its questions in this try's order, their answers, and how many tries are left. The
-- answer to a question, which competency it is on and what was taken out are never here.

-- What a question's page is told of its body: a unit the student has to type themselves isn't printed.
create function fv.question_body(p fv.question) returns jsonb
language sql immutable set search_path = '' as $$
    select case when p.kind = 'number' and p.body ? 'unit' and p.answer->'rules'->'unit_required' = 'true'
                then p.body - 'unit' || '{"unit_hidden": true}' else p.body end
$$;

-- What a student is shown of a question, whatever the order of its lists.
create function fv.question_seen(p fv.question) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_build_object('kind', p.kind, 'prompt', p.prompt, 'multiple', p.is_multiple, 'passage', p.passage_id,
        'choices', (select jsonb_agg(e order by e->>'id' collate "C") from jsonb_array_elements(p.choices) e),
        'items', (select jsonb_agg(e order by e->>'id' collate "C") from jsonb_array_elements(p.body->'items') e),
        'bank', (select jsonb_agg(e order by e #>> '{}' collate "C") from jsonb_array_elements(p.body->'bank') e),
        'body', nullif(fv.question_body(p) - array['items', 'bank'] - case when p.kind = 'text' and p.body->'long' = 'true' then 'long' else '' end, '{}'))
$$;

-- What answers are kept by: the kind, and the ids of the choices, blanks and items they name.
create function fv.question_shape(p fv.question) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_build_array(p.kind, p.is_multiple, (
        select jsonb_agg(e->'id' order by e->>'id' collate "C")
          from (select jsonb_array_elements(p.choices) union all select jsonb_array_elements(p.body->'items')
                union all select jsonb_array_elements(p.body->'parts')) x (e) where jsonb_typeof(e) = 'object'))
$$;

create function fv.question_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
    -- An answer already sent would be marked as something the student never said.
    if fv.question_shape(new) <> fv.question_shape(old)
       and exists (select 1 from fv.try t where t.assessment_id = old.assessment_id and t.sent_at is not null and t.answers ? old.id::text) then
        raise exception 'an answered question keeps its kind and its choices' using errcode = '22023';
    end if;
    if fv.question_seen(new) is distinct from fv.question_seen(old) then new.version := old.version + 1; end if;
    return new;
end;
$$;
create trigger question_changed before update on fv.question for each row execute function fv.question_changed();

-- The quiz on a piece of work, as it stands for one student today: { tries, open, closes_on, opens_on, writes_on }. Null: it isn't
-- one they may open. A day of their own to write it on is its due date, and it is closed until then; Missing and Excused have none.
create function fv.quiz_window(p fv.assessment, p_student uuid, p_today date) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
               'tries', p.quiz->'tries', 'open', w.is_open and p_today >= coalesce(d.day, p_today), 'closes_on', w.closes,
               'opens_on', case when p_today < d.day then d.day end, 'writes_on', d.day)
      from (select (select (m.put #>> '{}')::date from fv.mark_part m where m.student_id = p_student and m.assessment_id = p.id
                       and m.part = 'writeOn' and not fv.is_withheld(p_student, p.id)) as day) d
     cross join lateral fv.window_of(
         case when p.quiz->>'afterDue' = 'until' and (p.quiz->>'openUntil')::date < coalesce(d.day, p.due) then 'keep' else p.quiz->>'afterDue' end,
         coalesce(d.day, p.due), (p.quiz->>'openUntil')::date, p.class_id, p_today) w
     where p.quiz is not null and p.scoring <> 'reading' and p.way = 'alone' and fv.is_listed(p, p_student, p_today)
$$;

-- Null: as many as they like.
create function fv.tries_left(p_student uuid, p fv.assessment) returns integer
language sql stable set search_path = '' as $$
    select case when (p.quiz->>'tries')::integer > 0 then greatest((p.quiz->>'tries')::integer - count(*), 0)::integer end
      from fv.try t where t.student_id = p_student and t.assessment_id = p.id and t.gone_at is null
       and not t.is_reopened
$$;

-- The ids of a question's choices, mixed when they are to be. In the right order an ordering is mixed again, and after twelve tries
-- its first goes last.
create function fv.mixed(p_choices jsonb, p_kind text, p_is_shuffled boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _right jsonb := (select jsonb_agg(c->'id' order by n) from jsonb_array_elements(p_choices) with ordinality x (c, n));
    _ids   jsonb := _right;
begin
    if p_kind = 'choice' and not coalesce(p_is_shuffled, false) then return _right; end if;
    for _try in 1..12 loop
        select jsonb_agg(c order by random()) into _ids from jsonb_array_elements(_right) c;
        exit when p_kind <> 'order' or _ids <> _right;
    end loop;
    if p_kind = 'order' and _ids = _right then _ids := (_ids - 0) || jsonb_build_array(_ids->0); end if;
    return _ids;
end;
$$;

-- A new try's order: { seed, questions, choices }. Questions under one passage stay together. What is matched to and what is put in
-- order are always mixed, and an ordering never starts right. seed places whatever is added later (fv.quiz_choices).
create function fv.quiz_order(p fv.assessment) returns jsonb
language sql set search_path = '' as $$
    select jsonb_build_object(
        'seed', gen_random_uuid(),
        'questions', coalesce((
            select jsonb_agg(u.id order by b.r, b.first, u.n)
              from (select min(q.position) as first, array_agg(q.id order by q.position, q.id) as ids,
                           case when p.quiz->>'shufflesQuestions' = 'true' then random() end as r
                      from fv.question q where q.assessment_id = p.id and q.gone_at is null group by coalesce(q.passage_id, q.id)) b
             cross join lateral unnest(b.ids) with ordinality u (id, n)), '[]'),
        'choices', coalesce((
            select jsonb_object_agg(q.id, fv.mixed(q.choices, q.kind, p.quiz->>'shufflesChoices' = 'true')) from fv.question q
             where q.assessment_id = p.id and q.gone_at is null and q.kind in ('choice', 'match', 'order')), '{}'))
$$;

-- A question's choices as this try shows them: { id, text }. Those its order names keep that order. One added since lands where the seed
-- puts it, the same place each time, for what is matched to or put in order; else last. What no order names, a whole ordering added since,
-- is mixed by the seed, and never shown right.
create function fv.quiz_choices(p fv.question, p_order jsonb) returns jsonb
language sql stable set search_path = '' as $$
    with c as (
        select x.e, x.n, o.n as named, md5(coalesce(p_order->>'seed', p_order::text) || (x.e->>'id')) as draw
          from jsonb_array_elements(p.choices) with ordinality x (e, n)
          left join lateral (select min(y.n) as n from jsonb_array_elements_text(p_order->'choices'->p.id::text) with ordinality y (id, n)
                              where y.id = x.e->>'id') o on true),
    -- The named ones take their own draws back in rising order, so mixing them with the rest keeps theirs.
    placed as (
        select c.e, c.n, c.named, case when p.kind in ('match', 'order') then coalesce(d.draw, c.draw) end as draw
          from c left join (select n, row_number() over (order by named, n) as r from c where named is not null) m on m.n = c.n
          left join (select draw, row_number() over (order by draw collate "C") as r from c where named is not null) d on d.r = m.r),
    shown as (
        select jsonb_agg(jsonb_build_object('id', e->'id', 'text', e->'text') order by draw collate "C", named nulls last, n) as list,
               jsonb_agg(e->'id' order by draw collate "C", named nulls last, n) = jsonb_agg(e->'id' order by n)
                   and p.kind = 'order' and bool_and(named is null) and count(*) > 1 as is_right from placed)
    select case when is_right then coalesce((
        select a.list from (
            select g, jsonb_agg(jsonb_build_object('id', c.e->'id', 'text', c.e->'text') order by h.draw collate "C", c.n) as list,
                   jsonb_agg(c.e->'id' order by h.draw collate "C", c.n) = jsonb_agg(c.e->'id' order by c.n) as is_right
              from generate_series(1, 11) g cross join c
             cross join lateral (select md5(coalesce(p_order->>'seed', p_order::text) || '#' || g || (c.e->>'id')) as draw) h group by g) a
         where not a.is_right order by a.g limit 1), (list - 0) || jsonb_build_array(list->0)) else list end from shown
$$;

-- The questions of a try, numbered: those its order names, then any added since, each passage's together where its first is.
create function fv.quiz_questions(p_assessment uuid, p_order jsonb) returns jsonb
language sql stable set search_path = '' as $$
    with listed as (
        select q.id, q.passage_id, row_number() over (order by o.n nulls last, q.position, q.id) as at
          from fv.question q
          left join lateral (select min(x.n) as n from jsonb_array_elements_text(p_order->'questions') with ordinality x (id, n)
                              where x.id = q.id::text) o on true
         where q.assessment_id = p_assessment and q.gone_at is null),
    grouped as (select l.*, min(l.at) over (partition by coalesce(l.passage_id, l.id)) as block from listed l)
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', q.id, 'number', n.n, 'kind', q.kind, 'prompt', q.prompt, 'points', q.points, 'multiple', q.is_multiple,
               'body', fv.question_body(q), 'choices', fv.quiz_choices(q, p_order),
               'passage', (select jsonb_build_object('id', p.id, 'title', p.title, 'text', p.words) from fv.passage p
                            where p.id = q.passage_id and p.gone_at is null)) order by n.n), '[]')
      from (select id, row_number() over (order by block, at) as n from grouped) n join fv.question q on q.id = n.id
$$;

-- Those of this try's questions that were answered before the teacher last changed them.
create function fv.try_changed(p fv.try) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(q.id order by q.id::text collate "C"), '[]') from fv.question q
     where q.assessment_id = p.assessment_id and q.gone_at is null and p.answers ? q.id::text
       and coalesce((p.answered->>q.id::text)::integer, 1) < q.version
$$;

-- The try a student has open: begun, or reopened after it was closed. No row: none.
create function fv.open_try(p_student uuid, p_assessment uuid) returns setof fv.try
language sql stable set search_path = '' as $$
    select t.* from fv.try t where t.student_id = p_student and t.assessment_id = p_assessment and t.sent_at is null and t.gone_at is null
     order by t.place desc limit 1
$$;

create function fv.last_try(p_student uuid, p_assessment uuid) returns setof fv.try
language sql stable set search_path = '' as $$
    select t.* from fv.try t where t.student_id = p_student and t.assessment_id = p_assessment and t.sent_at is not null and t.gone_at is null
     order by t.place desc limit 1
$$;

-- Begins a try when there is one to begin: one their teacher gave them, their first, or another they ask for.
create function fv.try_begun(p_visit fv.visit, p fv.assessment, p_is_asked boolean) returns fv.try
language plpgsql set search_path = '' as $$
declare
    _t fv.try;
begin
    select * into _t from fv.open_try(p_visit.student, p.id);
    if _t.asked is not null then return _t; end if;
    if _t.id is null and not (
           coalesce((fv.quiz_window(p, p_visit.student, p_visit.today)->>'open')::boolean, false)
           and coalesce(fv.tries_left(p_visit.student, p) > 0, true)
           and (p_is_asked or not exists (select 1 from fv.last_try(p_visit.student, p.id)))) then
        return null;
    end if;
    insert into fv.try as t (id, class_id, student_id, assessment_id, place, asked, started_at, number)
    values (coalesce(_t.id, gen_random_uuid()), p.class_id, p_visit.student, p.id,
            coalesce(_t.place, (select max(place) + 1 from fv.try where student_id = p_visit.student and assessment_id = p.id and gone_at is null), 1),
            fv.quiz_order(p), now(), fv.class_turn(p.class_id))
        on conflict (id) do update set asked = excluded.asked, started_at = excluded.started_at, number = excluded.number
    returning * into _t;
    return _t;
end;
$$;

create function student_submit.quiz(p_session text, p_student uuid, p_work uuid, p_address text, p_is_new boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v  fv.visit := fv.visit_of(p_session, p_student);
    _a  fv.assessment;
    _w  jsonb;
    _t  fv.try;
    _no jsonb;
    _is_open_try boolean;
    _left        integer;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _a from fv.listed(_v, p_work);
    _w := fv.quiz_window(_a, p_student, _v.today);
    if _w is null then return fv.no('not_found'); end if;
    perform fv.class_lock(_v.class);
    _no := case when not exists (select 1 from fv.open_try(p_student, _a.id) t where t.asked is not null) then fv.card_may(_v.card, 'quiz', 600) end;
    if _no is not null then return _no; end if;
    _t := fv.try_begun(_v, _a, p_is_new);
    if _t.id is null and p_is_new then
        return fv.no(case when _w->>'open' = 'true' then 'no_tries_left' else 'quiz_closed' end);
    end if;
    _is_open_try := _t.id is not null;
    if _is_open_try then
        update fv.try set shown = (select coalesce(jsonb_object_agg(q.id, q.version), '{}') from fv.question q
                                    where q.assessment_id = _a.id and q.gone_at is null) || shown
         where id = _t.id returning * into _t;
    else
        select * into _t from fv.last_try(p_student, _a.id);
    end if;
    _left := fv.tries_left(p_student, _a);
    return jsonb_build_object(
        'ok', true,
        'quiz', _w - 'open' || jsonb_build_object('tries_left', _left, 'closed', _w->'open' = 'false'),
        'try', case when _t.id is not null then jsonb_build_object(
                   'number', _t.place, 'sent', _t.sent_at is not null, 'started_at', _t.started_at, 'sent_at', _t.sent_at,
                   'reopened', _t.is_reopened) end,
        'sent_tries', (select count(*) from fv.try t where t.student_id = p_student and t.assessment_id = _a.id and t.sent_at is not null and t.gone_at is null),
        'can_answer', _is_open_try and (_t.is_reopened or _w->>'open' = 'true'),
        'can_try_again', not _is_open_try and _w->>'open' = 'true' and coalesce(_left > 0, true),
        'questions', case when _t.id is null then '[]' else fv.quiz_questions(_a.id, _t.asked) end,
        'answers', (select coalesce(jsonb_object_agg(k, a), '{}') from jsonb_each(_t.answers) x (k, a)
                      join fv.question q on q.id::text = k and q.gone_at is null),
        'versions', case when _t.id is null then '{}' else (select coalesce(jsonb_object_agg(q.id, q.version), '{}') from fv.question q
                                                             where q.assessment_id = _a.id and q.gone_at is null) end,
        'changed', case when _is_open_try then fv.try_changed(_t) else '[]' end);
end;
$$;

create function student_submit.quiz_list(p_session text, p_student uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    return jsonb_build_object('ok', true, 'quizzes', (
        select coalesce(jsonb_agg(jsonb_build_object(
                   'assessment_id', a.id, 'tries_left', n.n, 'closed', w.w->'open' = 'false', 'has_open_try', o.id is not null,
                   'can_answer', case when o.id is not null then o.is_reopened or w.w->>'open' = 'true'
                                      else w.w->>'open' = 'true' and coalesce(n.n > 0, true) end,
                   'opens_on', w.w->'opens_on', 'writes_on', w.w->'writes_on') order by a.id), '[]')
          from fv.assessment a
         cross join lateral (select fv.quiz_window(a, p_student, _v.today) as w) w
         cross join lateral (select fv.tries_left(p_student, a) as n) n
          left join lateral fv.open_try(p_student, a.id) o on true
         where a.class_id = _v.class and w.w is not null));
end;
$$;

create function student_submit.quiz_picture(p_session text, p_student uuid, p_work uuid, p_picture uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
    _f fv.file;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select f.* into _f from fv.listed(_v, p_work) a, fv.file f
     where f.id = p_picture and f.assessment_id = a.id and f.kind = 'picture' and f.gone_at is null and f.arrived_at is not null
       and (fv.quiz_window(a, p_student, _v.today)) @> '{"opens_on": null}'
       and exists (select 1 from fv.question q where q.assessment_id = a.id and q.body->>'picture' = f.id::text);
    if _f.id is null then return fv.no('not_found'); end if;
    return jsonb_build_object(
        'ok', true, 'bucket', 'quiz-pictures', 'picture_id', _f.id, 'assessment_id', _f.assessment_id, 'description', _f.title,
        'mime', _f.type, 'bytes', _f.bytes,
        'path', concat_ws('/', _f.class_id, _f.assessment_id, _f.id) || case _f.type when 'image/webp' then '.webp' else '.jpg' end);
end;
$$;

grant execute on function student_submit.quiz(text, uuid, uuid, text, boolean), student_submit.quiz_list(text, uuid, text),
    student_submit.quiz_picture(text, uuid, uuid, uuid, text) to fv_student_submit;
