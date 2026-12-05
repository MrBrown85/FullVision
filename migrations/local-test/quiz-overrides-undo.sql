-- Undo for migrations/2026120501_quiz_overrides.sql (2026-12-05). Not applied anywhere but a throwaway database.
--
-- == Which lever: PART 0 first ==
-- PART 0 deletes nothing. PART 1 deletes the table and the two columns, and refuses while any teacher's override,
-- note, dropped or full-points question, or accepted answer is kept.
--
-- == PART 0, the stop that deletes nothing (recommended) ==
-- Puts fv_private.quiz_json, list_quiz_tries, confirm_quiz and student_submit.quiz_result back word for word as live
-- had them before the file (each edit reversed, then checked against the md5 live had), and drops the four new
-- functions (review_quiz_answer, note_quiz_answer, set_quiz_question_for_everyone, set_quiz_accepted). On the server
-- every quiz read, Confirm and returned view is then exactly as before the file: list_quiz leaves accepted out of
-- the key (a question still carries for_everyone, as list_quiz sends a question whole), list_quiz_tries leaves the
-- reviews out, confirm_quiz refuses a marking with out in it, and quiz_result sends no note and no accepted answer.
-- The table, the columns and what teachers saved stay.
-- What the app released with the file (G2 onward) then does: a review, note, Drop, Full Points or Count As Right is
-- refused as a missing function and dead-lettered in the teacher's outbox (the sync dot shows it); a Confirm that
-- carries an out question is refused (bad_marks); the card suggests from the key alone, since the reviews and
-- accepted answers no longer come back (for_everyone still does). No grade or score changes: a confirmed level
-- stays as written. Run PART 0 alone (from "PART 0 begins" to "PART 0 ends"). On a database without the file it
-- changes nothing; a second run changes nothing.
--
-- == PART 1, the full removal: the rest of this file ==
-- Only after an app that no longer sends the new calls has been released. Needs PART 0 first (run whole, the file
-- is PART 0 and then PART 1; alone, it stops if PART 0 has not run), then drops quiz_review and the two columns. It
-- stops with nothing changed while any row of quiz_review, any accepted answer or any for_everyone is kept: dropping
-- them would lose what teachers decided. Only on purpose, first:
--     delete from public.quiz_review;
--     update public.quiz_key set accepted = null where accepted is not null;
--     update public.quiz_question set for_everyone = null where for_everyone is not null;
-- No grade or score is touched by those (a confirmed level stays as written); suggestions go back to the key. It
-- locks quiz_question and quiz_key (access exclusive, held to commit) before it counts, so nothing is written between
-- the count and the drop; a save waits for it, or it gives up after five seconds with nothing changed. On a database
-- where the file was never applied it changes nothing; a second run changes nothing.

-- PART 0 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
  -- function, the file's text (taken out), live's text (put back): the file's edits, reversed
  _edits text[][] := array[
    array['fv_private.quiz_json(uuid)',
          $a$'key', jsonb_build_object('answer', k.answer, 'tolerance', k.tolerance, 'why', k.why, 'accepted', k.accepted)) as j$a$,
          $a$'key', jsonb_build_object('answer', k.answer, 'tolerance', k.tolerance, 'why', k.why)) as j$a$],
    array['public.list_quiz_tries(uuid)',
          $a$                                        from quiz_answer a where a.attempt_id = t.id), '[]'::jsonb),
                                  -- 2026120501: the teacher's word on each answer (quiz_review).
                                  'reviews', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', v.question_id, 'reason', v.reason, 'points', v.points,
                                                                          'note', v.note, 'note_only_me', v.note_only_me,
                                                                          'updated_at', v.updated_at) order by v.question_id)
                                        from quiz_review v where v.attempt_id = t.id), '[]'::jsonb))
                              order by t.try)$a$,
          $a$                                        from quiz_answer a where a.attempt_id = t.id), '[]'::jsonb))
                              order by t.try)$a$],
    array['public.confirm_quiz(uuid,jsonb,uuid)',
          $a$                                              or v->>'result' not in ('right', 'partly', 'wrong', 'waiting', 'out') then true
                                         -- 2026120501: out, a question that does not count for this student, earns 0.
                                         when v->>'result' = 'out' then (v->>'earned')::numeric <> 0
                                         else (v->>'earned')::numeric not between 0 and 100 end) then$a$,
          $a$                                              or v->>'result' not in ('right', 'partly', 'wrong', 'waiting') then true
                                         else (v->>'earned')::numeric not between 0 and 100 end) then$a$],
    array['public.confirm_quiz(uuid,jsonb,uuid)',
          $a$and result (right, partly, wrong or waiting, or out with earned 0).';$a$,
          $a$and result (right, partly, wrong or waiting).';$a$],
    array['student_submit.quiz_result(text,uuid,uuid,text)',
          $a$                                 'result', m.result)
                          -- 2026120501: the teacher's note on this answer, For the Student only (never Only Me).
                          || jsonb_build_object('note', (select v.note from quiz_review v
                                                          where v.attempt_id = _t.id and v.question_id = (q.e->>'id')::uuid
                                                            and not v.note_only_me))
                          || case when _z.shows = 'answers' then jsonb_build_object('answer', k.answer, 'why', k.why)
                                                                 || jsonb_build_object('accepted', k.accepted)
                                  else '{}'::jsonb end$a$,
          $a$                                 'result', m.result)
                          || case when _z.shows = 'answers' then jsonb_build_object('answer', k.answer, 'why', k.why)
                                  else '{}'::jsonb end$a$]

  ];
  _f    record;
  _md5  text;
  _def  text;
  _hits int;
  i     int;
begin
  -- Each function: as the file left it (put back), as live had it (left alone), or neither (stop).
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-replaced
      ('fv_private.quiz_json(uuid)', 'c1d41659890c23cb02d0f517cd5c037d', '1c8599062880527b4a8ad9abd4bb7b2b'),
      ('public.list_quiz_tries(uuid)', 'e929cbfe0aa1130741bd2b3af1615a2d', '78f60342e82639073b9a30eb9d9ab44e'),
      ('public.confirm_quiz(uuid,jsonb,uuid)', 'ee23f2910b1484f18a41ea76b08f0846', 'f7eb9fca29dfd3780aa1eb63d39ba25e'),
      ('student_submit.quiz_result(text,uuid,uuid,text)', '30ae0744d9bc53043e6df40dbee5274c', '4c24cd84522f1dcf9ddb3bfa1c599806')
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

drop function if exists public.review_quiz_answer(uuid, uuid, text, numeric, uuid);
drop function if exists public.note_quiz_answer(uuid, uuid, text, boolean, uuid);
drop function if exists public.set_quiz_question_for_everyone(uuid, text, uuid);
drop function if exists public.set_quiz_accepted(uuid, jsonb, boolean, uuid);

notify pgrst, 'reload schema';
commit;
-- PART 0 ends

-- PART 1 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.quiz_question, public.quiz_key in access exclusive mode;

do $remove$
declare
  _n   bigint;
  _f   record;
  _md5 text;
begin
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-after
      ('fv_private.quiz_json(uuid)', 'c1d41659890c23cb02d0f517cd5c037d'),
      ('public.list_quiz_tries(uuid)', 'e929cbfe0aa1130741bd2b3af1615a2d'),
      ('public.confirm_quiz(uuid,jsonb,uuid)', 'ee23f2910b1484f18a41ea76b08f0846'),
      ('student_submit.quiz_result(text,uuid,uuid,text)', '30ae0744d9bc53043e6df40dbee5274c')
      -- FINGERPRINTS-END
  ) as v(fn, before) loop
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
    if _md5 <> _f.before then
      raise exception '% is not live''s definition before the file (md5 %): run PART 0 first. Nothing was changed.', _f.fn, _md5;
    end if;
  end loop;
  if exists (select 1 from pg_proc where proname in ('review_quiz_answer', 'note_quiz_answer', 'set_quiz_question_for_everyone', 'set_quiz_accepted')) then
    raise exception 'A function of the file is still there: run PART 0 first. Nothing was changed.';
  end if;
  if to_regclass('public.quiz_review') is not null then
    lock table public.quiz_review in access exclusive mode;
    select count(*) into _n from public.quiz_review;
    if _n > 0 then
      raise exception '% answers have a teacher''s override or note; dropping quiz_review would lose them (the header says how to clear them on purpose). Nothing was changed.', _n;
    end if;
  end if;
  if exists (select 1 from pg_attribute where attrelid = 'public.quiz_key'::regclass and attname = 'accepted' and not attisdropped) then
    execute 'select count(*) from public.quiz_key where accepted is not null' into _n;
    if _n > 0 then
      raise exception '% questions have answers counted as right; dropping the column would lose them. Nothing was changed.', _n;
    end if;
  end if;
  if exists (select 1 from pg_attribute where attrelid = 'public.quiz_question'::regclass and attname = 'for_everyone' and not attisdropped) then
    execute 'select count(*) from public.quiz_question where for_everyone is not null' into _n;
    if _n > 0 then
      raise exception '% questions are dropped or give everyone full points; dropping the column would lose that. Nothing was changed.', _n;
    end if;
  end if;
  drop table if exists public.quiz_review;
  alter table public.quiz_key drop constraint if exists quiz_key_accepted_check;
  alter table public.quiz_key drop column if exists accepted;
  alter table public.quiz_question drop constraint if exists quiz_question_for_everyone_check;
  alter table public.quiz_question drop column if exists for_everyone;
end
$remove$;

notify pgrst, 'reload schema';
commit;
-- PART 1 ends
