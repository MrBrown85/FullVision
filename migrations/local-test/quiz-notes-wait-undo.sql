-- Undo for migrations/2026120503_quiz_notes_wait.sql (2026-12-05). Not applied anywhere but a throwaway database.
--
-- Puts student_submit.quiz_result back word for word as G1 (2026120501) left it: the edit of the file reversed, then
-- checked against G1's md5 before it is written. No table or row is touched. After it a note shows to a student as
-- soon as the quiz is returned, as G1 had it, even in a class that holds grades. On a database where the file was
-- not applied it changes nothing; a second run changes nothing. It stops with nothing changed if quiz_result is
-- neither G1's nor this file's.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
  _fn   text := 'student_submit.quiz_result(text,uuid,uuid,text)';
  _with text := $a$                                                            and not v.note_only_me
                                                            -- 2026120503: where grades wait for Return, a note waits too.
                                                            and (v.updated_at <= _at or not public._grade_return_holds(p_enrollment_id))))$a$;
  _find text := $a$                                                            and not v.note_only_me))$a$;
  _md5  text := coalesce(md5(pg_get_functiondef(to_regprocedure(_fn))), 'absent');
  _def  text;
  _hits int;
begin
  if _md5 = '4c24cd84522f1dcf9ddb3bfa1c599806' then
    return;
  end if;
  if _md5 <> 'cc857da0800cce5904b570e291db03a4' then
    raise exception '% is neither G1''s definition nor the file''s (md5 %). Nothing was changed.', _fn, _md5;
  end if;
  _def := pg_get_functiondef(_fn::regprocedure);
  _hits := (length(_def) - length(replace(_def, _with, ''))) / length(_with);
  if _hits <> 1 then
    raise exception '% has % matches for the edit of the file, expected 1. Nothing was changed.', _fn, _hits;
  end if;
  _def := replace(_def, _with, _find);
  if md5(_def) <> '4c24cd84522f1dcf9ddb3bfa1c599806' then
    raise exception '% with the edit reversed is not G1''s definition (md5 %). Nothing was changed.', _fn, md5(_def);
  end if;
  execute _def;
end
$stop$;

commit;
