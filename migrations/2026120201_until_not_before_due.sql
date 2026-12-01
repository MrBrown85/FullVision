-- A last day for sending that falls before the due date becomes Yes, Marked Late (2026-12-01).
--
-- THIS FILE DELETES NOTHING. It adds three trigger functions and their
-- triggers, and changes the rows that are wrong today (below, "What live
-- holds"): each goes from Until <day> to Keep Accepting. It replaces no
-- function.
--
-- == What broke, and why ==
-- Colin, Dec 1: students in his Social Studies 10 could not send work. The
-- camera button was gone, and a lock said "Hand this one in on paper". The
-- pieces were not late. Each had "Can Students Send After <due>?" set to
-- Until Nov 12, and its due date had been moved later, to Jan 31. The page
-- closes a piece the day after its last day, so these closed on Nov 13,
-- eleven weeks before they were due.
--
-- set_assessment_student_work already refuses a last day before the due
-- date ('accept_until is before the due date'). Nothing else checks it.
-- update_assessment, create_assessment, duplicate_assessment and
-- import_json_restore write due_date without looking at accept_until, and
-- save_quiz writes a quiz's accept_until without looking at the due date.
-- A piece whose last day was a week after its due date became wrong the
-- moment its due date moved more than a week later.
--
-- == What it does ==
-- The rule, in one place: when a piece or its quiz would take work Until a
-- day before its due date, it takes work after the due date marked late
-- instead (after_due 'keep', accept_until null). The teacher sees "Yes,
-- Marked Late"; the student keeps the camera button.
--
-- 1. assessment_until_not_before_due: BEFORE INSERT, or UPDATE OF due_date,
--    after_due or accept_until, on assessment. It changes only NEW, and only
--    when after_due is 'until' and accept_until < due_date. This covers every
--    write path above, and a write to the table straight through the API.
--    set_assessment_student_work refuses before it updates, so its error is
--    unchanged.
-- 2. quiz_until_not_before_due: BEFORE INSERT, or UPDATE OF after_due or
--    accept_until, on quiz. It reads the piece's due date. save_quiz now
--    stores Keep Accepting rather than a last day before the due date.
-- 3. assessment_due_moves_quiz: AFTER UPDATE OF due_date on assessment, when
--    the due date changed. It changes that piece's quiz the same way.
--    SECURITY DEFINER because teachers' role has no grant on quiz (save_quiz
--    is SECURITY DEFINER for the same reason); it touches only the quiz of
--    the row being updated. It leaves quiz.updated_at alone: save_quiz
--    compares updated_at to refuse a stale save, and a due date moved in
--    another tab must not make an open quiz unsaveable. If that open quiz
--    then saves its old Until day, trigger 2 makes it Keep Accepting again.
-- 4. The rows wrong today are corrected with the same rule.
--
-- Not changed: Until a day on or after the due date, Keep Accepting and No
-- (stop). A piece with no due date keeps its Until day (nothing to be late
-- for; the teacher form shows the row only with a due date). Work already
-- sent is untouched; is_late on a submission is decided when it is sent.
--
-- == What live holds (read-only, Dec 1) ==
-- migrations/local-test/until-not-before-due-live-precheck.sql:
--   assessment rows with after_due 'until' and accept_until < due_date: 1
--     (History 12, "Current Events: Week of October 26": Until Nov 12, due
--     Jan 31). The 12 in Social Studies 10 were set to Keep Accepting by
--     hand on Dec 1 on Colin's word.
--   quiz rows with the same: 0.
--   functions or triggers with this file's names: 0.
--
-- == Order with the app ==
-- Independent. The app now in teachers' browsers sends nothing this file
-- refuses: it only turns a stored Until into Keep Accepting. The app in the
-- same pull request reads the same rule, so Demo Mode and a class read
-- before the apply show what the server will store.
--
-- Tested on a throwaway PostgreSQL 17 rebuilt from the repo and proved equal
-- to it (scripts/db-rebuild.mjs --check), under ICU en-US and C:
-- migrations/local-test/until_not_before_due.py
-- (sections/2026-12-01-until-not-before-due.md).
-- Undo: migrations/local-test/until-not-before-due-undo.sql.
-- After: migrations/local-test/until-not-before-due-live-postcheck.sql.
--
-- One transaction: all or nothing. Safe to run twice.

begin;

set local lock_timeout = '5s';

-- == 1. The checks, before anything changes ==
-- Each function this file adds is absent (a first run) or exactly this
-- file's (a second run); each trigger name is free or runs this file's
-- function.
do $guard$
declare
    _f   record;
    _md5 text;
begin
    -- md5 of pg_get_functiondef on PostgreSQL 17, as this file makes it.
    for _f in select * from (values
        ('public._assessment_until_not_before_due()', '62d11ceebca8da8850f64deeaa26cb6c'),
        ('public._quiz_until_not_before_due()', 'b7b7bb3d7a6e6d666900f32caff933bc'),
        ('public._assessment_due_moves_quiz()', '955013e5aefe9c6928218ff81e9556d4')) v(sig, mine)
    loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.sig)));
        if _md5 is not null and _md5 <> _f.mine then
            raise exception '% exists and is not this file''s (found %). Nothing was changed.', _f.sig, _md5;
        end if;
    end loop;
    for _f in select * from (values
        ('public.assessment', 'assessment_until_not_before_due', 'public._assessment_until_not_before_due()'),
        ('public.quiz', 'quiz_until_not_before_due', 'public._quiz_until_not_before_due()'),
        ('public.assessment', 'assessment_due_moves_quiz', 'public._assessment_due_moves_quiz()')) v(tbl, trg, fn)
    loop
        if exists (select 1 from pg_trigger t
                    where t.tgrelid = _f.tbl::regclass and t.tgname = _f.trg
                      and t.tgfoid <> coalesce(to_regprocedure(_f.fn), 0)) then
            raise exception 'a trigger named % on % already runs another function. Nothing was changed.', _f.trg, _f.tbl;
        end if;
    end loop;
end
$guard$;

-- == 2. A piece: a last day before its due date becomes Keep Accepting ==
create or replace function public._assessment_until_not_before_due()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
    -- The trigger's WHEN has already found Until a day before the due date.
    new.after_due := 'keep';
    new.accept_until := null;
    return new;
end;
$function$;

drop trigger if exists assessment_until_not_before_due on public.assessment;
create trigger assessment_until_not_before_due
    before insert or update of due_date, after_due, accept_until on public.assessment
    for each row
    when (new.after_due = 'until' and new.accept_until < new.due_date)
    execute function public._assessment_until_not_before_due();

-- == 3. A quiz: the same, against its piece's due date ==
create or replace function public._quiz_until_not_before_due()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
    if exists (select 1 from assessment a
                where a.id = new.assessment_id and new.accept_until < a.due_date) then
        new.after_due := 'keep';
        new.accept_until := null;
    end if;
    return new;
end;
$function$;

drop trigger if exists quiz_until_not_before_due on public.quiz;
create trigger quiz_until_not_before_due
    before insert or update of after_due, accept_until on public.quiz
    for each row
    when (new.after_due = 'until')
    execute function public._quiz_until_not_before_due();

-- == 4. A due date moved later: the piece's quiz follows ==
create or replace function public._assessment_due_moves_quiz()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
    -- updated_at is left alone on purpose (the header, item 3).
    update quiz z
       set after_due = 'keep', accept_until = null
     where z.assessment_id = new.id
       and z.after_due = 'until'
       and z.accept_until < new.due_date;
    return null;
end;
$function$;

drop trigger if exists assessment_due_moves_quiz on public.assessment;
create trigger assessment_due_moves_quiz
    after update of due_date on public.assessment
    for each row
    when (new.due_date is distinct from old.due_date and new.due_date is not null)
    execute function public._assessment_due_moves_quiz();

-- Trigger functions are never called as RPCs.
revoke all on function public._assessment_until_not_before_due() from public, anon, authenticated;
revoke all on function public._quiz_until_not_before_due() from public, anon, authenticated;
revoke all on function public._assessment_due_moves_quiz() from public, anon, authenticated;

-- == 5. The rows wrong today ==
-- Writing the columns fires trigger 1, which makes the change; the SET says it
-- plainly too. The course's sync cursor moves with it, so an open app reloads it.
update public.assessment
   set after_due = 'keep', accept_until = null, updated_at = now()
 where after_due = 'until' and accept_until < due_date;

update public.quiz z
   set after_due = 'keep', accept_until = null
  from public.assessment a
 where a.id = z.assessment_id and z.after_due = 'until' and z.accept_until < a.due_date;

commit;
