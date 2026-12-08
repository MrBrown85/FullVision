-- Undo for migrations/2026120805_quiz_types_finish.sql (2026-12-08). Not applied anywhere but a throwaway database.
--
-- It puts student_submit._quiz_questions and student_submit._quiz_new_order back as live had them, byte for byte,
-- takes the file's one edit back out of public.get_class_bundle and of public.set_quiz_accepted, drops the triggers on
-- quiz_key and on a question's body, and the eight new functions, and checks each function is live's again by md5. It changes no row: a try's
-- stored order is never touched, so a try started while the file was on keeps the order it was given. Turn the
-- quizTypes build switch off first: without the file a Unit Required question shows its unit again, and the bundle
-- no longer names a student whose Short Answer waits.
--
-- On a database where the file was never applied it changes nothing; a second run changes nothing. One transaction:
-- all or nothing.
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
            ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17', 'ecd2deb4726f41d8c61b8587f1e221fc'),
            ('student_submit._quiz_new_order(uuid)', '8303f7bac78e3026473a56e7e9de7929', '228c204183510957587d892752c0a4c5'),
            ('public.get_class_bundle(uuid,bigint)', 'd4a7746139c21204ada79f487decb663', 'f1a9e13f5b152e62feeda5f5fb3d934b'),
            ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'a8480533e9755f21fcfd3c099206d16f', 'cd248a5baed76c86c268ff175f083533')
            -- FINGERPRINTS-END
        ) as v(fn, live, file)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live and _md5 <> _f.file then
            raise exception '% is neither live''s definition nor the file''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
        if (select proowner from pg_proc where oid = to_regprocedure(_f.fn)) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.fn, current_user;
        end if;
    end loop;
end
$guard$;

-- == 2. The two student-page functions as live had them ==
CREATE OR REPLACE FUNCTION student_submit._quiz_new_order(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    -- Every active question, shuffled when the quiz says so, else in position order, a passage's questions together
    -- in their order; each choice question's choices, shuffled when the quiz says so, else in the teacher's order. A
    -- matching question's matches and an ordering question's items are always shuffled (in the teacher's order the
    -- matches may line up with their items, and the items are the right order). seed mixes what a question added
    -- later brings (_quiz_questions). Made once, when a try starts. random() is drawn in the innermost select: a window
    -- function would draw it again for every row it reads.
    select jsonb_build_object(
        'seed', gen_random_uuid(),
        'questions', coalesce((select jsonb_agg(x.id order by x.r, x.first, x.position, x.id)
                                 from (select y.id, y.position, min(y.position) over u as first, max(y.r) over u as r
                                         from (select y.*, case when z.shuffle_questions then random() end as r
                                                 from quiz_question y where y.assessment_id = z.assessment_id and y.archived_at is null) y
                                       window u as (partition by coalesce(y.passage_id, y.id))) x), '[]'::jsonb),
        'choices', coalesce((select jsonb_object_agg(x.id::text,
                                        (select jsonb_agg(e->'id' order by case when z.shuffle_choices or x.kind <> 'choice' then random() end, t)
                                           from jsonb_array_elements(x.choices) with ordinality c(e, t)))
                               from quiz_question x
                              where x.assessment_id = z.assessment_id and x.archived_at is null
                                and x.kind in ('choice', 'match', 'order')), '{}'::jsonb))
      from quiz z where z.assessment_id = p_assessment_id;
$function$;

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

-- == 3. The file's two edits taken out ==
do $patch$
declare
  _edits text[][] := array[
    -- function, the file's text, live's text
    array['public.get_class_bundle(uuid,bigint)',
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
                                      offset 0)) w)$a$,
          $a$                                  and not exists (select 1 from public.score sc where sc.enrollment_id = t.enrollment_id
                                                     and sc.assessment_id = asm.id and sc.status in ('NS', 'EXC'))) w)$a$],
    array['public.set_quiz_accepted(uuid,jsonb,boolean,uuid)',
          $a$    perform 1 from quiz where assessment_id = _q.assessment_id for key share;
    -- 2026120805: the class's lock before the key's row: a change to the accepted answers moves the class's version
    -- (fv_private.quiz_key_touch), which takes it, and no quiz writer takes it after a row.
    perform _grade_return_lock_first((select a.course_id from assessment a where a.id = _q.assessment_id));
$a$,
          $a$    perform 1 from quiz where assessment_id = _q.assessment_id for key share;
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
    _hits := (length(_new) - length(replace(_new, _edits[i][2], ''))) / length(_edits[i][2]);
    continue when _hits = 0;   -- not there: live's already (a second run, or never applied)
    if _hits <> 1 then
      raise exception '% has % matches for the file''s text, expected 1. Nothing was changed.', _fn, _hits;
    end if;
    _new := replace(_new, _edits[i][2], _edits[i][3]);
  end loop;
  if _new <> _def then execute _new; end if;
end
$patch$;

-- == 4. The trigger and the new functions gone ==
drop trigger if exists course_sync_cursor_quiz_key_gradebook on public.quiz_key;
drop trigger if exists course_sync_cursor_quiz_question_body_gradebook on public.quiz_question;
drop function if exists fv_private.quiz_key_touch();
drop function if exists fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb);
drop function if exists fv_private.quiz_spelled(text,jsonb);
drop function if exists fv_private.quiz_unit_hidden(uuid);
drop function if exists fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb);
drop function if exists fv_private.quiz_number_read(jsonb,jsonb);
drop function if exists fv_private.quiz_number_unit(text);
drop function if exists fv_private.quiz_on_paper(double precision);

-- == 5. The last check: live's again ==
do $final$
declare
    _f    record;
    _md5  text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17'),
            ('student_submit._quiz_new_order(uuid)', '8303f7bac78e3026473a56e7e9de7929'),
            ('public.get_class_bundle(uuid,bigint)', 'd4a7746139c21204ada79f487decb663'),
            ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'a8480533e9755f21fcfd3c099206d16f')
            -- FINGERPRINTS-END
        ) as v(fn, live)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live then
            raise exception '% is not live''s after the undo (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_trigger where tgrelid = 'public.quiz_key'::regclass and not tgisinternal)
       or exists (select 1 from pg_trigger where tgname = 'course_sync_cursor_quiz_question_body_gradebook') then
        raise exception 'quiz_key or quiz_question still has this file''s trigger. Nothing was changed.';
    end if;
end
$final$;

commit;
