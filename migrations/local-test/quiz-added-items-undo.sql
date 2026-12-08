-- Undo for migrations/2026120702_quiz_added_items.sql (2026-12-07). Not applied anywhere but a throwaway database.
--
-- It puts student_submit._quiz_questions back word for word as live had it before the file (whole), and takes the
-- file's one edit out of student_submit.quiz_save; each is then checked against live's md5. It changes no row. An
-- item added to a matching or ordering question during a try shows last again, and a Text answer is trimmed of ASCII
-- white space only. The student page in the same pull request may stay: it trims a superset, so the server keeps
-- what it sends.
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
            ('student_submit._quiz_questions(uuid,jsonb)', 'c2695cc7d4f7a6f3f595388fdb36eaa0', '45b77116ae56a65b8686021536d40c17'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '54ac030fb8bc5a774f70d5a29a6387c3', 'f9db4df40fe4c349eeca8c96ba26e911')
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

-- == 2. _quiz_questions, whole, as live had it ==
CREATE OR REPLACE FUNCTION student_submit._quiz_questions(p_assessment_id uuid, p_order jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    -- The active questions in this order: those it names, as it names them, then any added since, by position;
    -- within a question the choices it names, then any added since, in the teacher's order. Numbered 1, 2, ...
    -- Only what a student may see: no key, no competency, no position, nothing archived.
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
               'choices', (select jsonb_agg(jsonb_build_object('id', e->'id', 'text', e->'text')
                                            order by (select min(o.n) from jsonb_array_elements_text(p_order->'choices'->(k.id::text))
                                                                      with ordinality o(id, n) where o.id = (e->>'id') collate "C") nulls last,
                                                     -- 2026120506: the matches or items of a question added after
                                                     -- the try started, mixed by its seed.
                                                     case when k.kind in ('match', 'order')
                                                          then md5(coalesce(p_order->>'seed', p_order::text) || (e->>'id')) collate "C" end, t)
                             from jsonb_array_elements(k.choices) with ordinality c(e, t)))
               order by k.num), '[]'::jsonb)
      from k;
$function$;

-- == 3. quiz_save: the file's edit taken out ==
do $patch$
declare
    _fn   constant text := 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)';
    _from constant text := $a$            -- White space at either end trimmed: ASCII's and the no-break spaces 160 and 8239, as every typed
            -- answer is (fv_private.quiz_answer_of; the student page's rule, shared/quiz-try-rules.js; 2026120702).
            _a := to_jsonb(btrim(p_answer #>> '{}', chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239)));$a$;
    _to   constant text := $a$            -- White space at either end trimmed (ASCII's, the same under every collation).
            _a := to_jsonb(regexp_replace((p_answer #>> '{}') collate "C", '^[[:space:]]+|[[:space:]]+$', '', 'g'));$a$;
    _def  text := pg_get_functiondef(to_regprocedure(_fn));
    _hits int;
begin
    _hits := (length(_def) - length(replace(_def, _from, ''))) / length(_from);
    if _hits = 0 then
        return;  -- live's already
    end if;
    if _hits <> 1 then
        raise exception '% has % copies of the file''s Text trim, expected 1. Nothing was changed.', _fn, _hits;
    end if;
    execute replace(_def, _from, _to);
end
$patch$;

-- == 4. Both as live had them ==
do $final$
declare
    _f    record;
    _md5  text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('student_submit._quiz_questions(uuid,jsonb)', 'c2695cc7d4f7a6f3f595388fdb36eaa0'),
            ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '54ac030fb8bc5a774f70d5a29a6387c3')
            -- FINGERPRINTS-END
        ) as v(fn, live)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live then
            raise exception '% has md5 %, not live''s %. Nothing was changed.', _f.fn, _md5, _f.live;
        end if;
    end loop;
end
$final$;

commit;
