-- Undo for migrations/2026120505_quiz_note_needs_return.sql (2026-12-05). Not applied anywhere but a throwaway database.
--
-- Puts public.note_quiz_answer back word for word as it was before the file: the edit of the file reversed, then
-- checked against that md5 before it is written. No table or row is touched. On a database where the file was not
-- applied it changes nothing; a second run changes nothing. It stops with nothing changed if note_quiz_answer is
-- neither the earlier one nor this file's.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
  _fn   text := 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)';
  _with text := $a$    if _note is null then
        -- No note: the row goes unless it holds a reason, which stays.$a$;
  _cut  text := $a$    -- 2026120505: a For the Student note changed after Return makes the grade need Return again (a draft that keeps
    -- the copy the student has), where grades wait for Return. Only Me, or no change to what the student sees, does not.
    update grade_return g set is_draft = true, returned_copy = g.working_copy
     where g.assessment_id = _t.assessment_id
       and g.enrollment_id = (select a.enrollment_id from quiz_attempt a where a.id = p_attempt_id)
       and not g.is_draft and g.returned_at is not null and g.working_copy is not null
       and _grade_return_holds(g.enrollment_id)
       and (select case when not v.note_only_me then v.note end from quiz_review v
             where v.attempt_id = p_attempt_id and v.question_id = p_question_id)
           is distinct from case when p_only_me then null else _note end;
$a$ || _with;
  _md5  text := coalesce(md5(pg_get_functiondef(to_regprocedure(_fn))), 'absent');
  _def  text;
  _hits int;
begin
  if _md5 = '4fa22174eb40a48a0630e1b2f05f662a' then
    return;
  end if;
  if _md5 <> '3c58d43e878481c65c64ec27b61b1ec1' then
    raise exception '% is neither the earlier definition nor the file''s (md5 %). Nothing was changed.', _fn, _md5;
  end if;
  _def := pg_get_functiondef(_fn::regprocedure);
  _hits := (length(_def) - length(replace(_def, _cut, ''))) / length(_cut);
  if _hits <> 1 then
    raise exception '% has % matches for the edit of the file, expected 1. Nothing was changed.', _fn, _hits;
  end if;
  _def := replace(_def, _cut, _with);
  if md5(_def) <> '4fa22174eb40a48a0630e1b2f05f662a' then
    raise exception '% with the edit reversed is not the earlier definition (md5 %). Nothing was changed.', _fn, md5(_def);
  end if;
  execute _def;
end
$stop$;

commit;
