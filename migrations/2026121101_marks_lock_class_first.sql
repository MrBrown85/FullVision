-- 2026121101_marks_lock_class_first.sql: every function that writes a rubric level, a competency level or a tick
-- takes the class's lock before its first mark row, so a save, a clear, a move, a restore and a delete no longer
-- deadlock with each other (2026-12-11). Applied to gradebook-prod on 2026-12-11, on Colin's OK.
--
-- THIS FILE CHANGES NO ROW WHEN APPLIED, AND NO FUNCTION'S RESULT. It changes the order in which thirteen functions
-- take their locks, and adds the three small functions that take them.
--
-- == What broke ==
-- Every write to a class locks the class (its course_sync_cursor row), from the row's course_sync_cursor trigger, so
-- after the row. A function that writes many rows locks its first row, then the class, then the rest; a function that
-- writes the score first (the clears) locks the score row, then the class, then the marks. Two such functions on the
-- same marks could each hold what the other waits for, and PostgreSQL cancels one with "deadlock detected": a save of
-- a level against a clear, a move against a clear, a deleted piece or student against a clear or a move, a removed
-- criterion against most of them. Found by the second review of 2026121005 (docs/decisions/2026-12-10-mark-audit.md:
-- 72 of 500 unforced pairs of a save and clear_score on one cell deadlocked); it is older than 2026121005, which
-- neither causes nor changes it. local-test/marks_lock.py, locks, as live is: 55 to 58 deadlocks in 2,166 runs. The
-- outbox retries a cancelled save (status 500 and up) and it landed on the first retry, so no mark was lost; but a
-- save can fail once, and a clear or a delete fails and is retried the same way.
--
-- == What it changes ==
-- One order for every path, the one the student-page functions already follow: a parent row first (the piece, the
-- student, the competency), then the class, then the rows under it.
--   1. Three new functions, SECURITY DEFINER with a fixed search path, that only a signed-in teacher (authenticated)
--      may run. Each locks only the signed-in teacher's own rows; for anything else it locks nothing and returns, and
--      the function that called it goes on to refuse it, or to do with it whatever it did before, as row security
--      decides.
--        fv_private.mark_lock_first(student, piece, competency): the piece's and the student's rows (FOR KEY SHARE, the
--          lock an insert's foreign key check takes anyway), then the competency's when one is given (the same), then
--          the class (_grade_return_lock_first, the function the student-page functions use). Only for a student and
--          a piece in one class.
--        fv_private.class_lock_first(classes): each class's lock, in id order.
--        fv_private.delete_lock_first(kind, id): the piece's or the competency's row FOR UPDATE (the lock its delete
--          takes anyway), then the class.
--   2. Each function below calls one of them before it reads or writes a mark or a score. Nothing else in them
--      changes: same arguments, same answers, same refusals.
--        upsert_rubric_score, set_rubric_check, upsert_score,
--        set_score_status, clear_score                         mark_lock_first(student, piece)
--        upsert_tag_score                                      mark_lock_first(student, piece, competency)
--        clear_row_scores, clear_column_scores                 class_lock_first(the class)
--        move_rubric_scores                                    class_lock_first(the piece's class), after its checks
--        import_json_restore                                   class_lock_first(every class whose existing students'
--                                                              scores and marks it restores), before the scores
--        delete_assessment                                     delete_lock_first('assessment', the piece)
--        delete_tag                                            delete_lock_first('tag', the competency)
--        delete_withdrawn_student                              class_lock_first(the student's class), after it locks
--                                                              the student, as it does today
-- Not changed: upsert_rubric already locks the rubric (a parent) and then the class before it removes a criterion, and
-- set_assessment_student_work, set_assessment_recording and save_push_subscription already lock a parent and then the
-- class. A criterion or a checkbox is never taken before the class, because upsert_rubric removes one after it holds
-- the class: a save takes those after the class, as its foreign key check does.
--
-- == What it does to existing rows ==
-- Nothing. No table, column, index, trigger or grant on a table changes.
--
-- == What applying it accepts ==
--   Each of these functions holds the class's lock from its start instead of from its first row, a few statements
--   longer; two writes in one class already took turns at the class lock, so they wait for each other as before. A
--   save reads the student and the piece once more and takes two (three for a competency level) row locks it took
--   anyway. A restore reads its payload's student ids once more.
--   Left as it is: a restore that also adds a class's students or pieces writes them before the classes' locks (each
--   such insert locks its class from its own trigger, parent then class, as before); and a restore's foreign key
--   checks lock the student and the piece after the class, so it could still meet a Student Work settings save or a
--   student being deleted on the same rows at the same moment. Not seen in the matrix below; a restore is a rare
--   whole-class step, and the outbox retries it.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; each function it relies on is live's
-- (_grade_return_lock_first, _grade_return_lock, fv_owns_course); each of the thirteen is live's, or as this file
-- leaves it (a second run); each new function is absent or as this file leaves it. Its last step checks that all
-- sixteen came out as written and that no role but the owner and authenticated may run a new function (read from the
-- ACLs, every role).
--
-- == What it does not depend on ==
-- Collation and locale: nothing is sorted or compared as text (classes are locked in uuid order). Time zone: no time
-- is read. Version: the guard stops on anything but 17. Search path: the file sets its own and the functions pin their
-- own. The applying role: CREATE OR REPLACE keeps each function's owner; grants are by name, every other grantee
-- revoked. Plain ASCII, no backslash-u.
--
-- == Locks ==
-- Applying: CREATE OR REPLACE FUNCTION takes no lock on any table and waits for no save; a call that has started
-- finishes with the old body, the next one gets the new. A 5 s lock timeout all the same.
-- At run time, as above. KEY SHARE does not wait for another KEY SHARE or for FOR NO KEY UPDATE (change_groups,
-- student_submit._team_begin), only for FOR UPDATE and a delete of that row.
-- local-test/marks_lock.py, locks: every writer and parent locker (grade_audit.py's 19), each against each in both
-- orders, paused before each of six shared resources, as live is and with this file: 55 to 58 deadlocks before, none
-- after.
--
-- == How to apply ==
-- Only on the owner's OK (rule 1). Rehearsed on a throwaway PostgreSQL 17
-- (local-test/sections/2026-12-11-marks-lock-class-first.md).
--   0. local-test/marks-lock-live-precheck.sql, read-only. Expected: no row NOT OK.
--   1. This whole file as one migration named marks_lock_class_first.
--   2. local-test/marks-lock-live-postcheck.sql. Every row ok.
-- It is safe to run twice. Undo (and fast stop: there is nothing to turn off but the order itself):
-- local-test/marks-lock-undo.sql puts the thirteen back byte for byte and drops the three new functions.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Replaced: as live has it, or as this file leaves it (a second run). New: absent, or as this file leaves it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text)', 'dcd964d7880a6391f44de117f0002489', '5d4d5352bf7ce3900d0a9d73ab741e07'),
            ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '3a878c46479fef1f84c18ffc0802e0cf', '77934e0ac739b95a4fb7beba156aa0a8'),
            ('public.set_rubric_check(uuid,uuid,uuid,boolean)', '808e93d54be8860029aadeb6fcc54d62', '01e587ee4a729550f753f0cc4406ba49'),
            ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', '3d9a25578ed55fb6645a4a9acf905f25', 'c5d60f5578e24438ff3f1b96ebdc7421'),
            ('public.set_score_status(uuid,uuid,text)', '292ce14dcbd7f86d76e9afda6fa3af20', '622c9b837b7488eec7dc432d3b6bbd38'),
            ('public.clear_score(uuid,uuid)', '7f374dfd28932a48b4356ef1a6038841', '240259c561c43e6f40d4f114f3d1b707'),
            ('public.clear_row_scores(uuid,uuid)', 'e1047f31e6fba6bb440391d497829901', '6cca8cae1c6cd49d34b4878ff14641f6'),
            ('public.clear_column_scores(uuid)', 'bdf852d2f758a969c1100db45bf61163', '69002c81b7888cf2eab3dce2dc70b78c'),
            ('public.move_rubric_scores(uuid,uuid,jsonb,jsonb,uuid)', 'eb9e161daa032f3b272435ec52a0bc7a', '50092881d6cb45481c4858a781ec5a73'),
            ('public.import_json_restore(jsonb,uuid)', '5d3591e474fc32ad82af4258b87b6932', '051589d8e2f45c5af66602aefbdbc674'),
            ('public.delete_assessment(uuid)', 'b0557c759c662175194a75bff27c7001', '3cfeec6333de8b94e29461282bea4e49'),
            ('public.delete_tag(uuid)', '47f70892bd70be92dafe0e8c7a6488de', '199799d5401b016f9fe4b8df7295b962'),
            ('public.delete_withdrawn_student(uuid,uuid)', 'ad4c98f316f4f41f7ac7eec80f1c0093', '21e1551ae49288597508c730a4d8f4b0'),
            ('fv_private.mark_lock_first(uuid,uuid,uuid)', 'absent', 'e6ec74c7b22f6c638f024c8fbc0cb939'),
            ('fv_private.class_lock_first(uuid[])', 'absent', 'ac10eb85706365f9223de9e38ca212ec'),
            ('fv_private.delete_lock_first(text,uuid)', 'absent', '319a83830de75c85b97e525d1d5f8aba')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
end
$guard$;

-- == 1. The locks a write takes first ==
CREATE OR REPLACE FUNCTION fv_private.mark_lock_first(p_enrollment_id uuid, p_assessment_id uuid, p_tag_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _course uuid;
begin
    -- Only the signed-in teacher's own student and piece, in one class. Anything else locks nothing: the function that
    -- called this refuses it, or does with it whatever it did before, as row security decides.
    select e.course_id into _course
      from enrollment e
      join assessment a on a.course_id = e.course_id
     where e.id = p_enrollment_id and a.id = p_assessment_id and fv_owns_course(e.course_id);
    if _course is null then
        return;
    end if;
    -- The parents first: the lock each foreign key check would take later, taken now, before the class.
    perform 1 from assessment where id = p_assessment_id for key share;
    perform 1 from enrollment where id = p_enrollment_id for key share;
    if p_tag_id is not null then
        perform 1 from tag t join section s on s.id = t.section_id
         where t.id = p_tag_id and s.course_id = _course
           for key share of t;
    end if;
    -- Then the class.
    perform _grade_return_lock_first(_course);
end;
$function$;

CREATE OR REPLACE FUNCTION fv_private.class_lock_first(p_course_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _c uuid;
begin
    -- The signed-in teacher's own classes only, each once, in id order, so two calls that lock the same classes take
    -- them in the same order.
    for _c in
        select distinct x from unnest(p_course_ids) x where x is not null and fv_owns_course(x) order by x
    loop
        perform _grade_return_lock_first(_c);
    end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION fv_private.delete_lock_first(p_kind text, p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _course uuid;
begin
    -- The row about to be deleted (the lock its delete takes anyway), then its class; only the signed-in teacher's own.
    if p_kind = 'assessment' then
        select a.course_id into _course from assessment a
         where a.id = p_id and fv_owns_course(a.course_id)
           for update of a;
    elsif p_kind = 'tag' then
        select s.course_id into _course from tag t join section s on s.id = t.section_id
         where t.id = p_id and fv_owns_course(s.course_id)
           for update of t;
    else
        raise exception 'delete_lock_first: unknown kind %', p_kind using errcode = '22023';
    end if;
    if _course is not null then
        perform _grade_return_lock_first(_course);
    end if;
end;
$function$;

-- Supabase's default privileges give a new function to every API role, and live may give it to others: every grantee
-- but the owner is revoked, then a signed-in teacher may run them (the functions that call them run as the teacher).
do $grants$
declare
    _r record;
begin
    for _r in
        select distinct p.oid, a.grantee from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         where p.oid in ('fv_private.mark_lock_first(uuid,uuid,uuid)'::regprocedure, 'fv_private.class_lock_first(uuid[])'::regprocedure,
                         'fv_private.delete_lock_first(text,uuid)'::regprocedure)
           and a.grantee <> p.proowner
    loop
        execute format('revoke all on function %s from %s', _r.oid::regprocedure,
                       case when _r.grantee = 0 then 'public' else quote_ident(_r.grantee::regrole::text) end);
    end loop;
end
$grants$;
grant execute on function fv_private.mark_lock_first(uuid,uuid,uuid) to authenticated;
grant execute on function fv_private.class_lock_first(uuid[]) to authenticated;
grant execute on function fv_private.delete_lock_first(text,uuid) to authenticated;

-- == 2. The writers call them first ==
-- Each is live's body with one statement (and its comment) added.
CREATE OR REPLACE FUNCTION public.upsert_rubric_score(p_enrollment_id uuid, p_assessment_id uuid, p_criterion_id uuid, p_value integer, p_modifier smallint DEFAULT 0, p_comment text DEFAULT NULL::text, p_beyond text DEFAULT NULL::text, p_own_comment text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _note text; _beyond text; _own text;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);

    if p_value is null or p_value = 0 then
        -- No level: keep the row only for its notes.
        select comment, beyond, own_comment into _note, _beyond, _own from rubric_score
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and criterion_id = p_criterion_id;
        if p_comment is not null then _note := nullif(p_comment, ''); end if;
        if p_beyond is not null then _beyond := nullif(p_beyond, ''); end if;
        if p_own_comment is not null then _own := nullif(p_own_comment, ''); end if;
        if _note is null and _beyond is null and _own is null then
            delete from rubric_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and criterion_id = p_criterion_id;
            return null;
        end if;
        insert into rubric_score (enrollment_id, assessment_id, criterion_id, value, modifier, comment, beyond, own_comment)
        values (p_enrollment_id, p_assessment_id, p_criterion_id, null, 0, _note, _beyond, _own)
        on conflict (enrollment_id, assessment_id, criterion_id) do update
           set value = null, modifier = 0, comment = _note, beyond = _beyond, own_comment = _own, updated_at = now()
        returning id into _id;
        return _id;
    end if;

    insert into rubric_score (enrollment_id, assessment_id, criterion_id, value, modifier, comment, beyond, own_comment)
    values (p_enrollment_id, p_assessment_id, p_criterion_id, p_value, coalesce(p_modifier, 0),
            nullif(p_comment, ''), nullif(p_beyond, ''), nullif(p_own_comment, ''))
    on conflict (enrollment_id, assessment_id, criterion_id) do update
       set value = excluded.value,
           modifier = excluded.modifier,
           comment = case when p_comment is null then rubric_score.comment else nullif(p_comment, '') end,
           beyond = case when p_beyond is null then rubric_score.beyond else nullif(p_beyond, '') end,
           own_comment = case when p_own_comment is null then rubric_score.own_comment else nullif(p_own_comment, '') end,
           updated_at = now()
    returning id into _id;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_tag_score(p_enrollment_id uuid, p_assessment_id uuid, p_tag_id uuid, p_value integer, p_modifier smallint DEFAULT 0, p_comment text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _rubric uuid; _mode text; _note text;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, the competency, then the class, before any mark or score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id, p_tag_id);

    select rubric_id, score_mode into _rubric, _mode from assessment where id = p_assessment_id;
    if _rubric is not null then
        raise exception 'tag_score is not used for rubric assessments' using errcode = '22023';
    end if;

    if _mode in ('points', 'complete') then
        delete from tag_score
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        return upsert_score(p_enrollment_id, p_assessment_id, p_value);
    end if;

    if p_value is null or p_value = 0 then
        -- No level: keep the row only for its comment.
        if p_comment is null then
            select comment into _note from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        else
            _note := nullif(p_comment, '');
        end if;
        if _note is null then
            delete from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
            return null;
        end if;
        insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
        values (p_enrollment_id, p_assessment_id, p_tag_id, null, 0, _note)
        on conflict (enrollment_id, assessment_id, tag_id) do update
           set value = null, modifier = 0, comment = _note, updated_at = now()
        returning id into _id;
        return _id;
    end if;

    insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
    values (p_enrollment_id, p_assessment_id, p_tag_id, p_value, coalesce(p_modifier, 0), nullif(p_comment, ''))
    on conflict (enrollment_id, assessment_id, tag_id) do update
       set value = excluded.value,
           modifier = excluded.modifier,
           comment = case when p_comment is null then tag_score.comment else nullif(p_comment, '') end,
           updated_at = now()
    returning id into _id;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.set_rubric_check(p_enrollment_id uuid, p_assessment_id uuid, p_check_id uuid, p_on boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);

    -- The check must sit in the rubric the assessment uses. Row security on
    -- the joined tables keeps this to the teacher's own classes.
    if not exists (
        select 1
          from criterion_check ck
          join criterion c on c.id = ck.criterion_id
          join assessment a on a.rubric_id = c.rubric_id
         where ck.id = p_check_id and a.id = p_assessment_id
    ) then
        raise exception 'check % is not in the rubric of assessment %', p_check_id, p_assessment_id
            using errcode = '22023';
    end if;

    if coalesce(p_on, false) then
        insert into rubric_check_score (enrollment_id, assessment_id, check_id)
        values (p_enrollment_id, p_assessment_id, p_check_id)
        on conflict do nothing;
        return true;
    end if;

    delete from rubric_check_score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and check_id = p_check_id;
    return false;
end;
$function$;

CREATE OR REPLACE FUNCTION public.upsert_score(p_enrollment_id uuid, p_assessment_id uuid, p_value numeric, p_modifier smallint DEFAULT NULL::smallint, p_out_of numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _id uuid; _old_v numeric; _old_m smallint; _old_o numeric;
    _m smallint := coalesce(p_modifier, 0);
    _o numeric;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    if p_out_of is not null and not (p_out_of >= 0 and p_out_of <= 100000) then
        raise exception 'bad_out_of' using errcode = '22023',
            detail = 'A score''s own total is more than 0 and at most 100000; 0 clears it; null keeps the one the score has.';
    end if;
    -- A new row: its total is the one given (0 and a cleared score have none).
    _o := case when p_value is null or p_out_of = 0 then null else p_out_of end;

    insert into score (enrollment_id, assessment_id, value, modifier, out_of)
    values (p_enrollment_id, p_assessment_id, p_value, _m, _o)
    on conflict (enrollment_id, assessment_id) do nothing
    returning id into _id;

    if _id is not null then
        return _id;
    end if;

    select id, value, modifier, out_of into _id, _old_v, _old_m, _old_o
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    -- Null keeps the row's total; 0 and a cleared score clear it; a number sets it.
    _o := case when p_value is null or p_out_of = 0 then null when p_out_of is null then _old_o else p_out_of end;

    if _old_v is distinct from p_value or _old_m is distinct from _m or _old_o is distinct from _o then
        update score set value = p_value, modifier = _m, out_of = _o, scored_at = now(), updated_at = now()
         where id = _id;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.set_score_status(p_enrollment_id uuid, p_assessment_id uuid, p_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    if p_status is not null and p_status not in ('NS','EXC','LATE') then
        raise exception 'invalid status %', p_status using errcode = '22023';
    end if;

    select id into _id
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;

    if _id is null then
        insert into score (enrollment_id, assessment_id, status)
        values (p_enrollment_id, p_assessment_id, p_status)
        returning id into _id;
    else
        update score set status = p_status, updated_at = now() where id = _id;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_score(p_enrollment_id uuid, p_assessment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _keep boolean;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score or mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);

    select id,
           status is not null
           or nullif(btrim(comment), '') is not null
           or report_note is not null
      into _id, _keep
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    if _id is not null then
        if _keep then
            update score set value = null, modifier = 0, updated_at = now() where id = _id;
        else
            delete from score where id = _id;
        end if;
    end if;
    delete from rubric_score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    delete from tag_score    where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_row_scores(p_enrollment_id uuid, p_course_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The class before any score or mark row: the one order every writer of marks follows (2026121101).
    perform fv_private.class_lock_first(array[p_course_id]);

    delete from score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    get diagnostics _n = row_count;
    delete from rubric_score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    delete from tag_score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    return _n;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_column_scores(p_assessment_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The class before any score or mark row: the one order every writer of marks follows (2026121101).
    perform fv_private.class_lock_first(array(select course_id from assessment where id = p_assessment_id));

    delete from score        where assessment_id = p_assessment_id;
    get diagnostics _n = row_count;
    delete from rubric_score where assessment_id = p_assessment_id;
    delete from tag_score    where assessment_id = p_assessment_id;
    return _n;
end; $function$;

CREATE OR REPLACE FUNCTION public.move_rubric_scores(p_assessment_id uuid, p_rubric_id uuid, p_criterion_map jsonb, p_check_map jsonb DEFAULT '{}'::jsonb, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached  jsonb;
    _course  uuid;
    _moved   int := 0;
    _checks  int := 0;
    _result  jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'assessment % not found', p_assessment_id using errcode = '42501';
    end if;
    _cached := fv_idem_check(p_idempotency_key, 'move_rubric_scores');
    if _cached is not null then return _cached; end if;

    -- The copy must be a rubric in the assessment's class.
    select a.course_id into _course from assessment a where a.id = p_assessment_id;
    -- The class before any mark row: the one order every writer of marks follows (2026121101).
    perform fv_private.class_lock_first(array[_course]);
    if not exists (select 1 from rubric r where r.id = p_rubric_id and r.course_id = _course) then
        raise exception 'rubric % is not in the class of assessment %', p_rubric_id, p_assessment_id
            using errcode = '22023';
    end if;
    -- Every target criterion is on that rubric; every target check on one of its criteria.
    if exists (
        select 1 from jsonb_each_text(coalesce(p_criterion_map, '{}')) m
         where not exists (select 1 from criterion c where c.id = m.value::uuid and c.rubric_id = p_rubric_id)
    ) then
        raise exception 'a target criterion is not on rubric %', p_rubric_id using errcode = '22023';
    end if;
    if exists (
        select 1 from jsonb_each_text(coalesce(p_check_map, '{}')) m
         where not exists (
            select 1 from criterion_check ck join criterion c on c.id = ck.criterion_id
             where ck.id = m.value::uuid and c.rubric_id = p_rubric_id)
    ) then
        raise exception 'a target check is not on rubric %', p_rubric_id using errcode = '22023';
    end if;

    -- Draft and Returned: the updates below point scores at the copy's
    -- criteria and checkboxes. They are a rubric move, not a change to any
    -- grade, and the triggers read this flag to know it. Only a move to
    -- another rubric is one: a map that starts from a criterion or checkbox
    -- of the target rubric itself swaps levels inside one rubric, and that
    -- is a change like any other.
    perform set_config('fv.moving_rubric',
        case when exists (select 1 from jsonb_each_text(coalesce(p_criterion_map, '{}')) m
                            join criterion c on c.id::text = m.key where c.rubric_id = p_rubric_id)
               or exists (select 1 from jsonb_each_text(coalesce(p_check_map, '{}')) m
                            join criterion_check ck on ck.id::text = m.key
                            join criterion c on c.id = ck.criterion_id where c.rubric_id = p_rubric_id)
             then '' else 'on' end, true);

    update rubric_score rs
       set criterion_id = m.value::uuid, updated_at = now()
      from jsonb_each_text(coalesce(p_criterion_map, '{}')) m
     where rs.assessment_id = p_assessment_id
       and rs.criterion_id = m.key::uuid
       -- a score already on the new criterion (a retry) is left as it is
       and not exists (select 1 from rubric_score x
                        where x.enrollment_id = rs.enrollment_id and x.assessment_id = p_assessment_id
                          and x.criterion_id = m.value::uuid);
    get diagnostics _moved = row_count;

    update rubric_check_score cs
       set check_id = m.value::uuid
      from jsonb_each_text(coalesce(p_check_map, '{}')) m
     where cs.assessment_id = p_assessment_id
       and cs.check_id = m.key::uuid
       and not exists (select 1 from rubric_check_score x
                        where x.enrollment_id = cs.enrollment_id and x.assessment_id = p_assessment_id
                          and x.check_id = m.value::uuid);
    get diagnostics _checks = row_count;

    -- The copies kept for students follow the scores to the new ids, also
    -- where the working copy no longer has the row.
    perform fv_private.grade_return_remap(p_assessment_id, p_criterion_map, p_check_map);
    perform set_config('fv.moving_rubric', '', true);

    _result := jsonb_build_object('scores', _moved, 'checks', _checks);
    perform fv_idem_store(p_idempotency_key, 'move_rubric_scores', _result);
    return _result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.import_json_restore(p_payload jsonb, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _uid uuid := (select auth.uid());
    _row jsonb;
    _id uuid;
    _sid uuid;
    _students jsonb := '{}'::jsonb;  -- payload student id -> student id used
    _used jsonb := '{}'::jsonb;      -- existing student ids already matched
    _n_courses int := 0; _n_rc int := 0; _n_cat int := 0;
    _n_subj int := 0; _n_cg int := 0; _n_sect int := 0; _n_tag int := 0;
    _n_mod int := 0; _n_rub int := 0; _n_crit int := 0; _n_ct int := 0; _n_chk int := 0;
    _n_stu int := 0; _n_matched int := 0; _n_enr int := 0; _n_asm int := 0; _n_at int := 0;
    _n_scr int := 0; _n_rs int := 0; _n_ts int := 0; _n_rcs int := 0;
    _n_note int := 0; _n_goal int := 0; _n_refl int := 0; _n_ovr int := 0;
    _n_ctag int := 0; _n_obs int := 0; _n_tr int := 0;
    _cached jsonb; _result jsonb;
    _bad text;
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
        raise exception 'p_payload must be an object' using errcode = '22023';
    end if;
    _cached := fv_idem_check(p_idempotency_key, 'import_json_restore');
    if _cached is not null then return _cached; end if;
    perform set_config('fv.restoring', 'on', true);

    if p_payload ? 'courses' then
      for _row in select * from jsonb_array_elements(p_payload->'courses') loop
        insert into course (id, teacher_id, name, grade_level, description, color,
                            is_archived, grading_system, calc_method, decay_weight,
                            timezone, late_work_policy, grading_scale, category_weights,
                            round_percent, reporting_terms, block, recent_score_limit,
                            level_order, curriculum_tags, folders_count_as_one,
                            courses_count_equally, student_page_enabled, return_grades)
        values ((_row->>'id')::uuid, _uid,
                coalesce(_row->>'name','Untitled'),
                _row->>'grade_level', _row->>'description', _row->>'color',
                coalesce((_row->>'is_archived')::boolean, false),
                coalesce(_row->>'grading_system','proficiency'),
                coalesce(_row->>'calc_method','average'),
                nullif(_row->>'decay_weight','')::numeric,
                coalesce(_row->>'timezone','America/Vancouver'),
                _row->>'late_work_policy',
                case when jsonb_typeof(_row->'grading_scale') = 'object' then _row->'grading_scale' end,
                case when jsonb_typeof(_row->'category_weights') = 'object' then _row->'category_weights' end,
                nullif(_row->>'round_percent','')::boolean,
                case when jsonb_typeof(_row->'reporting_terms') in ('object','array') then _row->'reporting_terms' end,
                nullif(_row->>'block',''),
                nullif(_row->>'recent_score_limit','')::smallint,
                coalesce(_row->>'level_order','desc'),
                case when jsonb_typeof(_row->'curriculum_tags') = 'array'
                     then array(select jsonb_array_elements_text(_row->'curriculum_tags')) end,
                coalesce((_row->>'folders_count_as_one')::boolean, true),
                coalesce((_row->>'courses_count_equally')::boolean, false),
                -- A backup from before Draft and Returned has neither: the
                -- student page is off and no choice is made (works as on_save).
                coalesce((_row->>'student_page_enabled')::boolean, false),
                nullif(_row->>'return_grades', ''))
        on conflict (id) do update set
          name=excluded.name, grade_level=excluded.grade_level,
          description=excluded.description, color=excluded.color,
          is_archived=excluded.is_archived, grading_system=excluded.grading_system,
          calc_method=excluded.calc_method, decay_weight=excluded.decay_weight,
          timezone=excluded.timezone, late_work_policy=excluded.late_work_policy,
          grading_scale=excluded.grading_scale, category_weights=excluded.category_weights,
          round_percent=excluded.round_percent, reporting_terms=excluded.reporting_terms,
          block=excluded.block, recent_score_limit=excluded.recent_score_limit,
          level_order=excluded.level_order, curriculum_tags=excluded.curriculum_tags,
          folders_count_as_one=excluded.folders_count_as_one,
          courses_count_equally=excluded.courses_count_equally,
          student_page_enabled=excluded.student_page_enabled, return_grades=excluded.return_grades,
          updated_at=now();
        _n_courses := _n_courses + 1;
      end loop;
    end if;

    if p_payload ? 'report_configs' then
      for _row in select * from jsonb_array_elements(p_payload->'report_configs') loop
        insert into report_config (course_id, preset, blocks_config)
        values ((_row->>'course_id')::uuid,
                coalesce(_row->>'preset','standard'),
                _row->'blocks_config')
        on conflict (course_id) do update set
          preset=excluded.preset, blocks_config=excluded.blocks_config, updated_at=now();
        _n_rc := _n_rc + 1;
      end loop;
    end if;

    if p_payload ? 'categories' then
      for _row in select * from jsonb_array_elements(p_payload->'categories') loop
        insert into category (id, course_id, name, weight, display_order, calc_mode)
        values ((_row->>'id')::uuid, (_row->>'course_id')::uuid,
                coalesce(_row->>'name',''),
                coalesce((_row->>'weight')::numeric, 0),
                coalesce((_row->>'display_order')::int, 0),
                coalesce(_row->>'calc_mode','points'))
        on conflict (id) do update set
          name=excluded.name, weight=excluded.weight,
          display_order=excluded.display_order, calc_mode=excluded.calc_mode, updated_at=now();
        _n_cat := _n_cat + 1;
      end loop;
    end if;

    if p_payload ? 'subjects' then
      for _row in select * from jsonb_array_elements(p_payload->'subjects') loop
        insert into subject (id, course_id, name, display_order, color)
        values ((_row->>'id')::uuid, (_row->>'course_id')::uuid,
                coalesce(_row->>'name',''), coalesce((_row->>'display_order')::int, 0),
                _row->>'color')
        on conflict (id) do update set name=excluded.name, display_order=excluded.display_order,
          color=excluded.color, updated_at=now();
        _n_subj := _n_subj + 1;
      end loop;
    end if;

    if p_payload ? 'competency_groups' then
      for _row in select * from jsonb_array_elements(p_payload->'competency_groups') loop
        insert into competency_group (id, course_id, name, color, display_order, counts_as_one)
        values ((_row->>'id')::uuid, (_row->>'course_id')::uuid,
                coalesce(_row->>'name',''), _row->>'color',
                coalesce((_row->>'display_order')::int, 0),
                coalesce((_row->>'counts_as_one')::boolean, true))
        on conflict (id) do update set name=excluded.name, color=excluded.color,
          display_order=excluded.display_order, counts_as_one=excluded.counts_as_one, updated_at=now();
        _n_cg := _n_cg + 1;
      end loop;
    end if;

    if p_payload ? 'sections' then
      for _row in select * from jsonb_array_elements(p_payload->'sections') loop
        insert into section (id, course_id, subject_id, competency_group_id, name, display_order, color)
        values ((_row->>'id')::uuid, (_row->>'course_id')::uuid,
                (_row->>'subject_id')::uuid,
                nullif(_row->>'competency_group_id','')::uuid,
                coalesce(_row->>'name',''),
                coalesce((_row->>'display_order')::int, 0),
                _row->>'color')
        on conflict (id) do update set
          subject_id=excluded.subject_id, competency_group_id=excluded.competency_group_id,
          name=excluded.name, display_order=excluded.display_order, color=excluded.color,
          updated_at=now();
        _n_sect := _n_sect + 1;
      end loop;
    end if;

    if p_payload ? 'tags' then
      for _row in select * from jsonb_array_elements(p_payload->'tags') loop
        insert into tag (id, section_id, code, label, i_can_text, i_can_statements, source_text, bank_id, display_order)
        values ((_row->>'id')::uuid, (_row->>'section_id')::uuid,
                _row->>'code', coalesce(_row->>'label',''), _row->>'i_can_text',
                coalesce(array(select jsonb_array_elements_text(
                    case when jsonb_typeof(_row->'i_can_statements') = 'array'
                         then _row->'i_can_statements' else '[]'::jsonb end)), '{}'),
                _row->>'source_text', _row->>'bank_id',
                coalesce((_row->>'display_order')::int, 0))
        on conflict (id) do update set
          code=excluded.code, label=excluded.label, i_can_text=excluded.i_can_text,
          i_can_statements=case when _row ? 'i_can_statements' then excluded.i_can_statements else tag.i_can_statements end,
          source_text=case when _row ? 'source_text' then excluded.source_text else tag.source_text end,
          bank_id=case when _row ? 'bank_id' then excluded.bank_id else tag.bank_id end,
          display_order=excluded.display_order, updated_at=now();
        _n_tag := _n_tag + 1;
      end loop;
    end if;

    if p_payload ? 'modules' then
      for _row in select * from jsonb_array_elements(p_payload->'modules') loop
        insert into module (id, course_id, name, color, display_order)
        values ((_row->>'id')::uuid, (_row->>'course_id')::uuid,
                coalesce(_row->>'name',''), _row->>'color',
                coalesce((_row->>'display_order')::int, 0))
        on conflict (id) do update set name=excluded.name, color=excluded.color,
          display_order=excluded.display_order, updated_at=now();
        _n_mod := _n_mod + 1;
      end loop;
    end if;

    if p_payload ? 'rubrics' then
      for _row in select * from jsonb_array_elements(p_payload->'rubrics') loop
        insert into rubric (id, course_id, name, style, scale, overall_comments)
        values ((_row->>'id')::uuid, (_row->>'course_id')::uuid, coalesce(_row->>'name',''),
                coalesce(_row->>'style','standard'),
                case when jsonb_typeof(_row->'scale') = 'array' then _row->'scale' end,
                case when jsonb_typeof(_row->'overall_comments') = 'array'
                     then public._rubric_comment_list(_row->'overall_comments', false) else '[]'::jsonb end)
        on conflict (id) do update set name=excluded.name, style=excluded.style, scale=excluded.scale, overall_comments=excluded.overall_comments, updated_at=now();
        _n_rub := _n_rub + 1;
      end loop;
    end if;

    if p_payload ? 'criteria' then
      for _row in select * from jsonb_array_elements(p_payload->'criteria') loop
        insert into criterion (id, rubric_id, name,
          level_4_descriptor, level_3_descriptor, level_2_descriptor, level_1_descriptor,
          level_4_value, level_3_value, level_2_value, level_1_value, weight, display_order,
          level_5_descriptor, level_6_descriptor, grade_individually, comments)
        values ((_row->>'id')::uuid, (_row->>'rubric_id')::uuid,
                coalesce(_row->>'name',''),
                _row->>'level_4_descriptor', _row->>'level_3_descriptor',
                _row->>'level_2_descriptor', _row->>'level_1_descriptor',
                coalesce((_row->>'level_4_value')::numeric, 4),
                coalesce((_row->>'level_3_value')::numeric, 3),
                coalesce((_row->>'level_2_value')::numeric, 2),
                coalesce((_row->>'level_1_value')::numeric, 1),
                coalesce((_row->>'weight')::numeric, 1.0),
                coalesce((_row->>'display_order')::int, 0),
                _row->>'level_5_descriptor', _row->>'level_6_descriptor',
                coalesce(case when jsonb_typeof(_row->'grade_individually') = 'boolean'
                              then (_row->'grade_individually')::boolean end, false),
                case when jsonb_typeof(_row->'comments') = 'array'
                     then public._rubric_comment_list(_row->'comments', true)
                     else '[]'::jsonb end)
        on conflict (id) do update set
          name=excluded.name,
          level_4_descriptor=excluded.level_4_descriptor, level_3_descriptor=excluded.level_3_descriptor,
          level_2_descriptor=excluded.level_2_descriptor, level_1_descriptor=excluded.level_1_descriptor,
          level_5_descriptor=excluded.level_5_descriptor, level_6_descriptor=excluded.level_6_descriptor,
          comments=excluded.comments, grade_individually=excluded.grade_individually,
          level_4_value=excluded.level_4_value, level_3_value=excluded.level_3_value,
          level_2_value=excluded.level_2_value, level_1_value=excluded.level_1_value,
          weight=excluded.weight, display_order=excluded.display_order, updated_at=now();
        _n_crit := _n_crit + 1;
      end loop;
    end if;

    if p_payload ? 'criterion_tags' then
      for _row in select * from jsonb_array_elements(p_payload->'criterion_tags') loop
        insert into criterion_tag (criterion_id, tag_id)
        values ((_row->>'criterion_id')::uuid, (_row->>'tag_id')::uuid)
        on conflict do nothing;
        _n_ct := _n_ct + 1;
      end loop;
    end if;

    -- Competencies a whole rubric scores.
    if p_payload ? 'rubric_tags' then
      for _row in select * from jsonb_array_elements(p_payload->'rubric_tags') loop
        insert into rubric_tag (rubric_id, tag_id)
        values ((_row->>'rubric_id')::uuid, (_row->>'tag_id')::uuid)
        on conflict do nothing;
        _n_ct := _n_ct + 1;
      end loop;
    end if;

    -- An Advanced Rubric's checkboxes.
    if p_payload ? 'criterion_checks' then
      for _row in select * from jsonb_array_elements(p_payload->'criterion_checks') loop
        insert into criterion_check (id, criterion_id, level, label, display_order)
        values ((_row->>'id')::uuid, (_row->>'criterion_id')::uuid,
                (_row->>'level')::smallint, coalesce(_row->>'label',''),
                coalesce((_row->>'display_order')::int, 0))
        on conflict (id) do update set level=excluded.level, label=excluded.label,
          display_order=excluded.display_order, updated_at=now();
        _n_chk := _n_chk + 1;
      end loop;
    end if;

    -- Students: one of the teacher's students with the same student number,
    -- else the backup's own student record, is used instead of a new one.
    -- RLS shows only the teacher's own students, so another teacher's
    -- backup always makes new records.
    if p_payload ? 'students' then
      for _row in select * from jsonb_array_elements(p_payload->'students') loop
        _sid := null;
        if nullif(btrim(_row->>'student_number'),'') is not null then
          select s.id into _sid from student s
           where s.teacher_id = _uid and s.student_number = btrim(_row->>'student_number')
             and not (_used ? s.id::text)
           order by s.created_at limit 1;
        end if;
        if _sid is null and nullif(_row->>'match_id','') is not null then
          select s.id into _sid from student s
           where s.teacher_id = _uid and s.id::text = _row->>'match_id'
             and not (_used ? s.id::text);
        end if;
        if _sid is not null then
          _n_matched := _n_matched + 1;
        else
          _sid := (_row->>'id')::uuid;
          insert into student (id, teacher_id, first_name, last_name, preferred_name,
                               pronouns, student_number, email, date_of_birth)
          values (_sid, _uid,
                  coalesce(_row->>'first_name',''),
                  _row->>'last_name', _row->>'preferred_name', _row->>'pronouns',
                  nullif(btrim(_row->>'student_number'),''), nullif(_row->>'email',''),
                  nullif(_row->>'date_of_birth','')::date)
          on conflict (id) do update set
            first_name=excluded.first_name, last_name=excluded.last_name,
            preferred_name=excluded.preferred_name, pronouns=excluded.pronouns,
            student_number=excluded.student_number, email=excluded.email,
            date_of_birth=excluded.date_of_birth, updated_at=now();
        end if;
        _used := _used || jsonb_build_object(_sid::text, true);
        _students := _students || jsonb_build_object(_row->>'id', _sid::text);
        _n_stu := _n_stu + 1;
      end loop;
    end if;

    if p_payload ? 'enrollments' then
      for _row in select * from jsonb_array_elements(p_payload->'enrollments') loop
        insert into enrollment (id, student_id, course_id, designations, roster_position,
                                is_flagged, withdrawn_at, enrolled_at)
        values ((_row->>'id')::uuid,
                coalesce(_students->>(_row->>'student_id'), _row->>'student_id')::uuid,
                (_row->>'course_id')::uuid,
                coalesce(array(select jsonb_array_elements_text(
                    case when jsonb_typeof(_row->'designations') = 'array'
                         then _row->'designations' else '[]'::jsonb end)), '{}'),
                coalesce((_row->>'roster_position')::int, 0),
                coalesce((_row->>'is_flagged')::boolean, false),
                nullif(_row->>'withdrawn_at','')::timestamptz,
                coalesce(nullif(_row->>'enrolled_at','')::timestamptz, now()))
        on conflict (id) do update set
          designations=excluded.designations, roster_position=excluded.roster_position,
          is_flagged=excluded.is_flagged, withdrawn_at=excluded.withdrawn_at, updated_at=now();
        _n_enr := _n_enr + 1;
      end loop;
    end if;

    if p_payload ? 'assessments' then
      for _row in select * from jsonb_array_elements(p_payload->'assessments') loop
        insert into assessment (id, course_id, category_id, title, description,
                                date_assigned, due_date, score_mode, max_points, weight,
                                evidence_type, rubric_id, module_id, display_order,
                                collab_mode, collab_config, core_competency_ids, is_draft)
        values ((_row->>'id')::uuid, (_row->>'course_id')::uuid,
                nullif(_row->>'category_id','')::uuid,
                coalesce(_row->>'title',''), _row->>'description',
                nullif(_row->>'date_assigned','')::date,
                nullif(_row->>'due_date','')::date,
                coalesce(_row->>'score_mode','proficiency'),
                nullif(_row->>'max_points','')::numeric,
                coalesce((_row->>'weight')::numeric, 1.0),
                _row->>'evidence_type',
                nullif(_row->>'rubric_id','')::uuid,
                nullif(_row->>'module_id','')::uuid,
                coalesce((_row->>'display_order')::int, 0),
                coalesce(_row->>'collab_mode','none'),
                case when jsonb_typeof(_row->'collab_config') = 'object' then _row->'collab_config' end,
                coalesce(array(select jsonb_array_elements_text(
                    case when jsonb_typeof(_row->'core_competency_ids') = 'array'
                         then _row->'core_competency_ids' else '[]'::jsonb end)), '{}'),
                -- 2026111701: a Draft in the backup comes back a Draft; a backup from before Drafts, assigned
                coalesce(case when jsonb_typeof(_row->'is_draft') = 'boolean' then (_row->>'is_draft')::boolean end, false))
        on conflict (id) do update set
          category_id=excluded.category_id, title=excluded.title, description=excluded.description,
          date_assigned=excluded.date_assigned, due_date=excluded.due_date,
          score_mode=excluded.score_mode, max_points=excluded.max_points, weight=excluded.weight,
          evidence_type=excluded.evidence_type, rubric_id=excluded.rubric_id,
          module_id=excluded.module_id, display_order=excluded.display_order,
          collab_mode=excluded.collab_mode, collab_config=excluded.collab_config,
          core_competency_ids=excluded.core_competency_ids, is_draft=excluded.is_draft, updated_at=now();
        _n_asm := _n_asm + 1;
      end loop;
    end if;

    if p_payload ? 'assessment_tags' then
      insert into assessment_tag (assessment_id, tag_id)
      select (r->>'assessment_id')::uuid, (r->>'tag_id')::uuid from jsonb_array_elements(case when jsonb_typeof(p_payload->'assessment_tags') = 'array' then p_payload->'assessment_tags' else '[]'::jsonb end) r
      on conflict do nothing;
      get diagnostics _n_at = row_count;
    end if;

    -- Every class whose students' scores and marks this restores, before the first of them: the one order every
    -- writer of marks follows (2026121101). A student the payload adds is in the table by now.
    perform fv_private.class_lock_first(array(
        select e.course_id from enrollment e
         where e.id in (select (r->>'enrollment_id')::uuid
                          from jsonb_array_elements(
                                 case when jsonb_typeof(p_payload->'scores') = 'array' then p_payload->'scores' else '[]'::jsonb end
                              || case when jsonb_typeof(p_payload->'rubric_scores') = 'array' then p_payload->'rubric_scores' else '[]'::jsonb end
                              || case when jsonb_typeof(p_payload->'tag_scores') = 'array' then p_payload->'tag_scores' else '[]'::jsonb end
                              || case when jsonb_typeof(p_payload->'rubric_check_scores') = 'array' then p_payload->'rubric_check_scores' else '[]'::jsonb end) r)));

    if p_payload ? 'scores' then
      insert into score (id, enrollment_id, assessment_id, value, status, comment, scored_at,
                         modifier, report_note, out_of)
      select distinct on ((r->>'enrollment_id')::uuid, (r->>'assessment_id')::uuid)
             coalesce(nullif(r->>'id','')::uuid, gen_random_uuid()),
             (r->>'enrollment_id')::uuid, (r->>'assessment_id')::uuid,
             nullif(r->>'value','')::numeric, r->>'status', r->>'comment',
             coalesce(nullif(r->>'scored_at','')::timestamptz, now()),
             coalesce((r->>'modifier')::smallint, 0),
             nullif(r->>'report_note',''),
             case when jsonb_typeof(r->'out_of') = 'number' and (r->>'out_of')::numeric > 0 and (r->>'out_of')::numeric <= 100000 then (r->>'out_of')::numeric end
        from jsonb_array_elements(case when jsonb_typeof(p_payload->'scores') = 'array' then p_payload->'scores' else '[]'::jsonb end) r
      on conflict (enrollment_id, assessment_id) do update set
        value=excluded.value, status=excluded.status, comment=excluded.comment,
        modifier=excluded.modifier, report_note=excluded.report_note, out_of=excluded.out_of, updated_at=now();
      get diagnostics _n_scr = row_count;
    end if;

    if p_payload ? 'rubric_scores' then
      insert into rubric_score (id, enrollment_id, assessment_id, criterion_id, value,
                                modifier, comment, beyond, own_comment)
      select distinct on ((r->>'enrollment_id')::uuid, (r->>'assessment_id')::uuid, (r->>'criterion_id')::uuid)
             coalesce(nullif(r->>'id','')::uuid, gen_random_uuid()),
             (r->>'enrollment_id')::uuid, (r->>'assessment_id')::uuid, (r->>'criterion_id')::uuid,
             (r->>'value')::int,
             coalesce((r->>'modifier')::smallint, 0),
             nullif(r->>'comment',''), nullif(r->>'beyond',''), nullif(r->>'own_comment','')
        from jsonb_array_elements(case when jsonb_typeof(p_payload->'rubric_scores') = 'array' then p_payload->'rubric_scores' else '[]'::jsonb end) r
      on conflict (enrollment_id, assessment_id, criterion_id) do update set
        value=excluded.value, modifier=excluded.modifier, comment=excluded.comment,
        beyond=excluded.beyond, own_comment=excluded.own_comment, updated_at=now();
      get diagnostics _n_rs = row_count;
    end if;

    if p_payload ? 'tag_scores' then
      insert into tag_score (id, enrollment_id, assessment_id, tag_id, value, modifier, comment)
      select distinct on ((r->>'enrollment_id')::uuid, (r->>'assessment_id')::uuid, (r->>'tag_id')::uuid)
             coalesce(nullif(r->>'id','')::uuid, gen_random_uuid()),
             (r->>'enrollment_id')::uuid, (r->>'assessment_id')::uuid, (r->>'tag_id')::uuid,
             (r->>'value')::int,
             coalesce((r->>'modifier')::smallint, 0),
             nullif(r->>'comment','')
        from jsonb_array_elements(case when jsonb_typeof(p_payload->'tag_scores') = 'array' then p_payload->'tag_scores' else '[]'::jsonb end) r
      on conflict (enrollment_id, assessment_id, tag_id) do update set
        value=excluded.value, modifier=excluded.modifier, comment=excluded.comment, updated_at=now();
      get diagnostics _n_ts = row_count;
    end if;

    -- Ticked Advanced Rubric checkboxes.
    if p_payload ? 'rubric_check_scores' then
      insert into rubric_check_score (enrollment_id, assessment_id, check_id)
      select (r->>'enrollment_id')::uuid, (r->>'assessment_id')::uuid, (r->>'check_id')::uuid
        from jsonb_array_elements(case when jsonb_typeof(p_payload->'rubric_check_scores') = 'array' then p_payload->'rubric_check_scores' else '[]'::jsonb end) r
      on conflict do nothing;
      get diagnostics _n_rcs = row_count;
    end if;

    if p_payload ? 'notes' then
      insert into note (id, enrollment_id, body, created_at)
      select coalesce(nullif(r->>'id','')::uuid, gen_random_uuid()),
             (r->>'enrollment_id')::uuid, coalesce(r->>'body',''),
             coalesce(nullif(r->>'created_at','')::timestamptz, now())
        from jsonb_array_elements(case when jsonb_typeof(p_payload->'notes') = 'array' then p_payload->'notes' else '[]'::jsonb end) r
      on conflict (id) do update set body=excluded.body;
      get diagnostics _n_note = row_count;
    end if;

    if p_payload ? 'goals' then
      insert into goal (id, enrollment_id, section_id, body)
      select distinct on ((r->>'enrollment_id')::uuid, (r->>'section_id')::uuid)
             coalesce(nullif(r->>'id','')::uuid, gen_random_uuid()),
             (r->>'enrollment_id')::uuid, (r->>'section_id')::uuid, coalesce(r->>'body','')
        from jsonb_array_elements(case when jsonb_typeof(p_payload->'goals') = 'array' then p_payload->'goals' else '[]'::jsonb end) r
      on conflict (enrollment_id, section_id) do update set body=excluded.body, updated_at=now();
      get diagnostics _n_goal = row_count;
    end if;

    if p_payload ? 'reflections' then
      insert into reflection (id, enrollment_id, section_id, body, confidence)
      select distinct on ((r->>'enrollment_id')::uuid, (r->>'section_id')::uuid)
             coalesce(nullif(r->>'id','')::uuid, gen_random_uuid()),
             (r->>'enrollment_id')::uuid, (r->>'section_id')::uuid, r->>'body',
             nullif(r->>'confidence','')::int
        from jsonb_array_elements(case when jsonb_typeof(p_payload->'reflections') = 'array' then p_payload->'reflections' else '[]'::jsonb end) r
      on conflict (enrollment_id, section_id) do update set
        body=excluded.body, confidence=excluded.confidence, updated_at=now();
      get diagnostics _n_refl = row_count;
    end if;

    if p_payload ? 'section_overrides' then
      insert into section_override (id, enrollment_id, section_id, level, reason)
      select distinct on ((r->>'enrollment_id')::uuid, (r->>'section_id')::uuid)
             coalesce(nullif(r->>'id','')::uuid, gen_random_uuid()),
             (r->>'enrollment_id')::uuid, (r->>'section_id')::uuid,
             (r->>'level')::int, r->>'reason'
        from jsonb_array_elements(case when jsonb_typeof(p_payload->'section_overrides') = 'array' then p_payload->'section_overrides' else '[]'::jsonb end) r
      on conflict (enrollment_id, section_id) do update set
        level=excluded.level, reason=excluded.reason, updated_at=now();
      get diagnostics _n_ovr = row_count;
    end if;

    if p_payload ? 'custom_tags' then
      for _row in select * from jsonb_array_elements(p_payload->'custom_tags') loop
        insert into custom_tag (id, course_id, label)
        values (coalesce(nullif(_row->>'id','')::uuid, gen_random_uuid()),
                (_row->>'course_id')::uuid, _row->>'label')
        on conflict (id) do update set label=excluded.label;
        _n_ctag := _n_ctag + 1;
      end loop;
    end if;

    -- Observations, with their students and competency. A sentence starter
    -- the teacher no longer has is dropped from the link, not the note.
    if p_payload ? 'observations' then
      for _row in select * from jsonb_array_elements(p_payload->'observations') loop
        _id := (_row->>'id')::uuid;
        insert into observation (id, course_id, body, sentiment, context_type, assessment_id,
                                 created_at, dims, level, template_id, follow_up_of, follow_up_kind)
        values (_id, (_row->>'course_id')::uuid, coalesce(_row->>'body',''),
                nullif(_row->>'sentiment',''), nullif(_row->>'context_type',''),
                nullif(_row->>'assessment_id','')::uuid,
                coalesce(nullif(_row->>'created_at','')::timestamptz, now()),
                coalesce(array(select jsonb_array_elements_text(
                    case when jsonb_typeof(_row->'dims') = 'array'
                         then _row->'dims' else '[]'::jsonb end)), '{}'),
                nullif(_row->>'level','')::smallint,
                (select t.id from observation_template t
                  where t.id::text = nullif(_row->>'template_id','')),
                nullif(_row->>'follow_up_of','')::uuid, nullif(_row->>'follow_up_kind',''))
        on conflict (id) do update set
          body=excluded.body, sentiment=excluded.sentiment, context_type=excluded.context_type,
          assessment_id=excluded.assessment_id, dims=excluded.dims, level=excluded.level,
          template_id=excluded.template_id, follow_up_kind=excluded.follow_up_kind, updated_at=now();
        insert into observation_student (observation_id, enrollment_id)
        select _id, e::uuid from jsonb_array_elements_text(
          case when jsonb_typeof(_row->'enrollment_ids') = 'array' then _row->'enrollment_ids' else '[]'::jsonb end) e
        on conflict do nothing;
        insert into observation_tag (observation_id, tag_id)
        select _id, t::uuid from jsonb_array_elements_text(
          case when jsonb_typeof(_row->'tag_ids') = 'array' then _row->'tag_ids' else '[]'::jsonb end) t
        on conflict do nothing;
        _n_obs := _n_obs + 1;
      end loop;
    end if;

    -- Term ratings, with the competencies, assessments and observations
    -- they name. After observations, which they can point to.
    if p_payload ? 'term_ratings' then
      for _row in select * from jsonb_array_elements(p_payload->'term_ratings') loop
        insert into term_rating (id, enrollment_id, term, narrative_html, work_habits_rating,
                                 participation_rating, social_traits, habits, approved_at,
                                 reporting_basis, ie_deadline, draft_meta, absences, lates)
        values (coalesce(nullif(_row->>'id','')::uuid, gen_random_uuid()),
                (_row->>'enrollment_id')::uuid, (_row->>'term')::int,
                _row->>'narrative_html',
                nullif(_row->>'work_habits_rating','')::int,
                nullif(_row->>'participation_rating','')::int,
                coalesce(array(select jsonb_array_elements_text(
                    case when jsonb_typeof(_row->'social_traits') = 'array'
                         then _row->'social_traits' else '[]'::jsonb end)), '{}'),
                case when jsonb_typeof(_row->'habits') = 'object' then _row->'habits' else '{}'::jsonb end,
                nullif(_row->>'approved_at','')::timestamptz,
                coalesce(nullif(_row->>'reporting_basis',''), 'grade'),
                nullif(_row->>'ie_deadline','')::date,
                case when jsonb_typeof(_row->'draft_meta') = 'object' then _row->'draft_meta' end,
                nullif(_row->>'absences','')::int,
                nullif(_row->>'lates','')::int)
        on conflict (enrollment_id, term) do update set
          narrative_html=excluded.narrative_html, work_habits_rating=excluded.work_habits_rating,
          participation_rating=excluded.participation_rating, social_traits=excluded.social_traits,
          habits=excluded.habits, approved_at=excluded.approved_at,
          reporting_basis=excluded.reporting_basis, ie_deadline=excluded.ie_deadline,
          draft_meta=excluded.draft_meta, absences=excluded.absences, lates=excluded.lates,
          updated_at=now()
        returning id into _id;
        insert into term_rating_strength (term_rating_id, tag_id)
        select _id, t::uuid from jsonb_array_elements_text(
          case when jsonb_typeof(_row->'strength_tag_ids') = 'array' then _row->'strength_tag_ids' else '[]'::jsonb end) t
        on conflict do nothing;
        insert into term_rating_growth_area (term_rating_id, tag_id)
        select _id, t::uuid from jsonb_array_elements_text(
          case when jsonb_typeof(_row->'growth_tag_ids') = 'array' then _row->'growth_tag_ids' else '[]'::jsonb end) t
        on conflict do nothing;
        insert into term_rating_assessment (term_rating_id, assessment_id)
        select _id, a::uuid from jsonb_array_elements_text(
          case when jsonb_typeof(_row->'mention_assessment_ids') = 'array' then _row->'mention_assessment_ids' else '[]'::jsonb end) a
        on conflict do nothing;
        insert into term_rating_observation (term_rating_id, observation_id)
        select _id, o::uuid from jsonb_array_elements_text(
          case when jsonb_typeof(_row->'mention_observation_ids') = 'array' then _row->'mention_observation_ids' else '[]'::jsonb end) o
        on conflict do nothing;
        _n_tr := _n_tr + 1;
      end loop;
    end if;

    -- Every other record a restored row names must be the teacher's own:
    -- RLS on each row checks only its own parent. A student is checked by
    -- teacher; any other record by whether RLS shows it. Each id is checked
    -- once: a class's thousands of scores name a few dozen records.
    select l.kind || ' ' || l.id into _bad
      from (
        select distinct v.kind,
               case when v.kind = 'student' then coalesce(_students->>n.id, n.id) else n.id end as id
          from (values
                  ('enrollments', 'student_id', 'student'),
                  ('sections', 'subject_id', 'subject'),
                  ('sections', 'competency_group_id', 'competency_group'),
                  ('assessments', 'category_id', 'category'),
                  ('assessments', 'rubric_id', 'rubric'),
                  ('assessments', 'module_id', 'module'),
                  ('assessment_tags', 'tag_id', 'tag'),
                  ('criterion_tags', 'tag_id', 'tag'),
                  ('rubric_tags', 'tag_id', 'tag'),
                  ('scores', 'assessment_id', 'assessment'),
                  ('rubric_scores', 'assessment_id', 'assessment'),
                  ('rubric_scores', 'criterion_id', 'criterion'),
                  ('tag_scores', 'assessment_id', 'assessment'),
                  ('tag_scores', 'tag_id', 'tag'),
                  ('rubric_check_scores', 'assessment_id', 'assessment'),
                  ('rubric_check_scores', 'check_id', 'criterion_check'),
                  ('goals', 'section_id', 'section'),
                  ('reflections', 'section_id', 'section'),
                  ('section_overrides', 'section_id', 'section'),
                  ('observations', 'assessment_id', 'assessment'),
                  ('observations', 'enrollment_ids', 'enrollment'),
                  ('observations', 'tag_ids', 'tag'),
                  ('term_ratings', 'strength_tag_ids', 'tag'),
                  ('term_ratings', 'growth_tag_ids', 'tag'),
                  ('term_ratings', 'mention_assessment_ids', 'assessment'),
                  ('term_ratings', 'mention_observation_ids', 'observation')
               ) v(arr, field, kind)
         cross join lateral jsonb_array_elements(
                 case when jsonb_typeof(p_payload->v.arr) = 'array' then p_payload->v.arr else '[]'::jsonb end) r
         cross join lateral (
                 select nullif(r->>v.field, '') as id where jsonb_typeof(r->v.field) is distinct from 'array'
                 union all
                 select e from jsonb_array_elements_text(
                     case when jsonb_typeof(r->v.field) = 'array' then r->v.field else '[]'::jsonb end) e
               ) n
      ) l
     where l.id is not null
       and not case l.kind
             when 'student' then exists (select 1 from student x where x.id = l.id::uuid and x.teacher_id = _uid)
             when 'subject' then exists (select 1 from subject x where x.id = l.id::uuid)
             when 'competency_group' then exists (select 1 from competency_group x where x.id = l.id::uuid)
             when 'category' then exists (select 1 from category x where x.id = l.id::uuid)
             when 'rubric' then exists (select 1 from rubric x where x.id = l.id::uuid)
             when 'module' then exists (select 1 from module x where x.id = l.id::uuid)
             when 'tag' then exists (select 1 from tag x where x.id = l.id::uuid)
             when 'assessment' then exists (select 1 from assessment x where x.id = l.id::uuid)
             when 'criterion' then exists (select 1 from criterion x where x.id = l.id::uuid)
             when 'criterion_check' then exists (select 1 from criterion_check x where x.id = l.id::uuid)
             when 'section' then exists (select 1 from section x where x.id = l.id::uuid)
             when 'enrollment' then exists (select 1 from enrollment x where x.id = l.id::uuid)
             when 'observation' then exists (select 1 from observation x where x.id = l.id::uuid)
           end
     limit 1;
    if _bad is not null then
        raise exception 'import_json_restore: % not found', _bad using errcode = 'P0002';
    end if;

    -- One cursor bump per restored course, now the rows are in, through the
    -- course's own trigger (the teacher can't call _touch_course_sync_cursor).
    -- Draft and Returned: the state in the backup, or Returned for a
    -- backup that has none. The score-table triggers stood aside above.
    perform fv_private.restore_grade_returns(p_payload);

    perform set_config('fv.restoring', '', true);
    if p_payload ? 'courses' then
      update course set updated_at = now()
       where id in (select (r->>'id')::uuid from jsonb_array_elements(p_payload->'courses') r);
    end if;

    _result := jsonb_build_object(
      'courses', _n_courses, 'report_configs', _n_rc, 'categories', _n_cat,
      'subjects', _n_subj, 'competency_groups', _n_cg,
      'sections', _n_sect, 'tags', _n_tag,
      'modules', _n_mod, 'rubrics', _n_rub, 'criteria', _n_crit, 'criterion_tags', _n_ct,
      'criterion_checks', _n_chk,
      'students', _n_stu, 'students_matched', _n_matched, 'student_ids', _students,
      'enrollments', _n_enr,
      'assessments', _n_asm, 'assessment_tags', _n_at,
      'scores', _n_scr, 'rubric_scores', _n_rs, 'tag_scores', _n_ts,
      'rubric_check_scores', _n_rcs,
      'notes', _n_note, 'goals', _n_goal, 'reflections', _n_refl,
      'section_overrides', _n_ovr, 'custom_tags', _n_ctag,
      'observations', _n_obs, 'term_ratings', _n_tr
    );
    perform fv_idem_store(p_idempotency_key, 'import_json_restore', _result);
    return _result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_assessment(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    -- The piece, then the class, before its scores and marks go with it: the one order every writer of marks follows
    -- (2026121101).
    perform fv_private.delete_lock_first('assessment', p_id);
    delete from assessment where id = p_id;
    if not found then raise exception 'assessment not found' using errcode = 'P0002'; end if;
end; $function$;

CREATE OR REPLACE FUNCTION public.delete_tag(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;
    -- The competency, then the class, before its levels go with it: the one order every writer of marks follows
    -- (2026121101).
    perform fv_private.delete_lock_first('tag', p_id);
    delete from tag where id = p_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.delete_withdrawn_student(p_enrollment_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached       jsonb;
    _student_id   uuid;
    _withdrawn_at timestamptz;
    _obs_ids      uuid[];
    _obs_deleted  int := 0;
    _student_gone boolean := false;
    _result       jsonb;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'delete_withdrawn_student');
    if _cached is not null then
        return _cached;
    end if;

    if not fv_owns_enrollment(p_enrollment_id) then
        raise exception 'enrollment not found' using errcode = 'P0002';
    end if;

    select student_id, withdrawn_at into _student_id, _withdrawn_at
      from enrollment where id = p_enrollment_id
       for update;
    if not found then
        raise exception 'enrollment not found' using errcode = 'P0002';
    end if;
    if _withdrawn_at is null then
        raise exception 'withdraw the student before deleting them' using errcode = '55000';
    end if;

    -- The student (locked above), then the class, before their scores and marks go with them: the one order every
    -- writer of marks follows (2026121101).
    perform fv_private.class_lock_first(array(select course_id from enrollment where id = p_enrollment_id));

    -- Observations about this student; the ones left about no one go too.
    select coalesce(array_agg(observation_id), '{}') into _obs_ids
      from observation_student where enrollment_id = p_enrollment_id;

    delete from enrollment where id = p_enrollment_id;

    delete from observation o
     where o.id = any(_obs_ids)
       and not exists (select 1 from observation_student os where os.observation_id = o.id);
    get diagnostics _obs_deleted = row_count;

    delete from student s
     where s.id = _student_id
       and not exists (select 1 from enrollment e where e.student_id = s.id);
    _student_gone := found;

    _result := jsonb_build_object(
        'enrollment_id', p_enrollment_id,
        'student_deleted', _student_gone,
        'observations_deleted', _obs_deleted
    );
    perform fv_idem_store(p_idempotency_key, 'delete_withdrawn_student', _result);
    return _result;
end;
$function$;

-- == 3. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text)', '5d4d5352bf7ce3900d0a9d73ab741e07'),
            ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '77934e0ac739b95a4fb7beba156aa0a8'),
            ('public.set_rubric_check(uuid,uuid,uuid,boolean)', '01e587ee4a729550f753f0cc4406ba49'),
            ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'c5d60f5578e24438ff3f1b96ebdc7421'),
            ('public.set_score_status(uuid,uuid,text)', '622c9b837b7488eec7dc432d3b6bbd38'),
            ('public.clear_score(uuid,uuid)', '240259c561c43e6f40d4f114f3d1b707'),
            ('public.clear_row_scores(uuid,uuid)', '6cca8cae1c6cd49d34b4878ff14641f6'),
            ('public.clear_column_scores(uuid)', '69002c81b7888cf2eab3dce2dc70b78c'),
            ('public.move_rubric_scores(uuid,uuid,jsonb,jsonb,uuid)', '50092881d6cb45481c4858a781ec5a73'),
            ('public.import_json_restore(jsonb,uuid)', '051589d8e2f45c5af66602aefbdbc674'),
            ('public.delete_assessment(uuid)', '3cfeec6333de8b94e29461282bea4e49'),
            ('public.delete_tag(uuid)', '199799d5401b016f9fe4b8df7295b962'),
            ('public.delete_withdrawn_student(uuid,uuid)', '21e1551ae49288597508c730a4d8f4b0'),
            ('fv_private.mark_lock_first(uuid,uuid,uuid)', 'e6ec74c7b22f6c638f024c8fbc0cb939'),
            ('fv_private.class_lock_first(uuid[])', 'ac10eb85706365f9223de9e38ca212ec'),
            ('fv_private.delete_lock_first(text,uuid)', '319a83830de75c85b97e525d1d5f8aba')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
    end loop;
    -- Every role, read from the ACLs (PUBLIC is grantee 0): none but the owner and authenticated may run the three new
    -- functions, and authenticated may.
    if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                where p.oid in ('fv_private.mark_lock_first(uuid,uuid,uuid)'::regprocedure, 'fv_private.class_lock_first(uuid[])'::regprocedure, 'fv_private.delete_lock_first(text,uuid)'::regprocedure)
                  and a.grantee <> p.proowner and a.grantee <> 'authenticated'::regrole)
       or exists (select 1 from unnest(array['fv_private.mark_lock_first(uuid,uuid,uuid)'::regprocedure, 'fv_private.class_lock_first(uuid[])'::regprocedure, 'fv_private.delete_lock_first(text,uuid)'::regprocedure]) f
                   where not has_function_privilege('authenticated', f, 'execute')) then
        raise exception 'a role but the owner and authenticated may run a new lock function, or authenticated may not. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
