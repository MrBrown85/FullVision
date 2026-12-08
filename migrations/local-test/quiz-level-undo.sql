-- Undo for migrations/2026120803_quiz_level.sql (2026-12-08). Not applied anywhere but a throwaway database.
--
-- It takes the file's four edits back out of public.confirm_quiz and student_submit.quiz_result, one exact edit at a
-- time, and checks each is then live's definition again by md5. It changes no row. A marking that names a level is
-- refused again, and a returned answer no longer carries its level; a marking already stored with a level stays as it
-- is (confirm_quiz reads no stored marking, and quiz_result then leaves the level out). Turn the quizTypes build
-- switch off first, or a Confirm with a level-assessed answer is refused.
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
            ('public.confirm_quiz(uuid,jsonb,uuid)', '33a12ff2fb7aedb0174eb78a951365ce', '332a220a1e9b58ea2968b6ca7879438a'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'b6a161785de01b03a86f9fbc8b5a2df8', 'de08171506b08e15efb7b72a81a002fe')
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

-- == 2. The file's edits taken out ==
do $patch$
declare
  _edits text[][] := array[
    -- function, the file's text, live's text
    array['public.confirm_quiz(uuid,jsonb,uuid)',
          $a$                                         when jsonb_typeof(v) <> 'object' or v - 'earned' - 'result' - 'level' <> '{}'::jsonb then true
                                         when jsonb_typeof(v->'earned') is distinct from 'number' or v->>'result' is null
                                              or v->>'result' not in ('right', 'partly', 'wrong', 'waiting', 'out', 'level') then true
                                         -- 2026120803: a Text answer assessed by level: its level, 1 to 4, with result
                                         -- level and earned 0, on a Text question with descriptors only; a level
                                         -- goes with result level and result level with a level.
                                         when v->>'result' = 'level' or v ? 'level' then
                                              not coalesce(v->>'result' = 'level' and (v->>'earned')::numeric = 0
                                                   and jsonb_typeof(v->'level') = 'number' and v->>'level' in ('1', '2', '3', '4')
                                                   and exists (select 1 from quiz_question q where q.id = k::uuid and q.kind = 'text'
                                                                 and jsonb_typeof(q.body->'levels') = 'array'), false)$a$,
          $a$                                         when jsonb_typeof(v) <> 'object' or v - 'earned' - 'result' <> '{}'::jsonb then true
                                         when jsonb_typeof(v->'earned') is distinct from 'number' or v->>'result' is null
                                              or v->>'result' not in ('right', 'partly', 'wrong', 'waiting', 'out') then true$a$],
    array['public.confirm_quiz(uuid,jsonb,uuid)',
          $a$                _bad := 'Each question is one of this quiz''s, with earned (0 to 100) and result (right, partly, wrong or waiting, or out with earned 0, or level with earned 0 and a level of 1 to 4 on a question assessed by level).';$a$,
          $a$                _bad := 'Each question is one of this quiz''s, with earned (0 to 100) and result (right, partly, wrong or waiting, or out with earned 0).';$a$],
    array['student_submit.quiz_result(text,uuid,uuid,text)',
          $a$                          || jsonb_build_object('note', _q->'notes'->(q.e->>'id'))
                          -- 2026120803: the level a Text answer assessed by level was given, as the copy's marking has it.
                          || case when m.level is not null then jsonb_build_object('level', m.level) else '{}'::jsonb end$a$,
          $a$                          || jsonb_build_object('note', _q->'notes'->(q.e->>'id'))$a$],
    array['student_submit.quiz_result(text,uuid,uuid,text)',
          $a$                 left join lateral (select x.v->'result' as result, x.v->'level' as level, true as marked$a$,
          $a$                 left join lateral (select x.v->'result' as result, true as marked$a$]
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
    continue when _hits = 0;   -- not there: live's already (a second run, or the file never applied)
    if _hits <> 1 then
      raise exception '% has % copies of the file''s text, expected 0 or 1. Nothing was changed.', _fn, _hits;
    end if;
    _new := replace(_new, _edits[i][2], _edits[i][3]);
  end loop;
  if _new <> _def then execute _new; end if;
end
$patch$;

-- == 3. Live's definitions again ==
do $final$
declare
    _f    record;
    _md5  text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('public.confirm_quiz(uuid,jsonb,uuid)', '33a12ff2fb7aedb0174eb78a951365ce'),
            ('student_submit.quiz_result(text,uuid,uuid,text)', 'b6a161785de01b03a86f9fbc8b5a2df8')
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
