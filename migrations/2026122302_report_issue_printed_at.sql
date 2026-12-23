-- 2026122302_report_issue_printed_at.sql: a printed report's copy can say when it was printed.
-- Not applied. Shown to Colin first (CLAUDE.md rule 1).
--
-- == What broke, and why this file ==
-- From One Report (Nov 2026) to Dec 23 the account refused every copy a teacher printed (2026122301), so those copies
-- are only on the computers that printed them. The app now sends them, but create_report_issue always stamps a copy
-- with the time it arrives: one printed on Dec 5 would read "Printed Dec 23" once the teacher signs out.
--
-- == What it changes ==
-- One function, create_report_issue. It gains a last argument, p_made_ms_ago (default null): how long ago the copy was
-- printed, in milliseconds. The account takes that from its own clock, as saves of marks and goals already do
-- (fv_private.change_time, 2026121601), so a computer with a wrong clock does no harm. An age below zero (the future)
-- counts as now, and one over 180 days as 180 days. With no age it stamps now(), as today. The sign-in, ownership,
-- student and idempotency checks, the search path and who may run it stay as they are.
-- The old seven-argument form is dropped and made again with eight, in one step: with both there, a call that sends
-- seven could mean either. An app already open sends seven, by name, and finds the new one.
--
-- == What it does to existing rows ==
-- Nothing. No row is read or changed.
--
-- == What applying it accepts ==
-- A signed-in teacher's app can date a new copy up to 180 days back, in that teacher's own class only.
--
-- == The checks it makes first ==
-- create_report_issue and change_time are the ones this was written against (md5 below), and only one form is there;
-- else it stops, changing nothing. One transaction, a lock timeout, safe to run twice. Nothing depends on the server's
-- time zone, locale or collation. No table is locked.
--
-- == How to apply ==
-- As one migration named report_issue_printed_at, best before the app that sends the age is released: a copy sent
-- before then is saved all the same, but with the day it was sent.
-- Rehearsed: migrations/local-test/sections/2026-12-23-report-issue-printed-at.md.
-- Undo: migrations/local-test/report-issue-printed-at-undo.sql.

begin;
set local lock_timeout = '3s';

do $guard$
declare
    _old text := md5(pg_get_functiondef(to_regprocedure('public.create_report_issue(uuid, integer, text, text, jsonb, jsonb, uuid)')));
    _new text := md5(pg_get_functiondef(to_regprocedure('public.create_report_issue(uuid, integer, text, text, jsonb, jsonb, uuid, bigint)')));
begin
    if not coalesce((_old = '14790ed39e4831db3c1f5901e6d7127f' and _new is null)
                    or (_old is null and _new = '00d859762a7251fd86e0d32120601b2c'), false) then
        raise exception 'create_report_issue is not the one this file was written against (found % and %); nothing changed',
            coalesce(_old, 'none'), coalesce(_new, 'none');
    end if;
    if md5(pg_get_functiondef(to_regprocedure('fv_private.change_time(bigint)'))) is distinct from 'a14aab459d4d7b19ee6eb5b4ba0d8db2' then
        raise exception 'fv_private.change_time is not the one this file was written against; nothing changed';
    end if;
end
$guard$;

drop function if exists public.create_report_issue(uuid, integer, text, text, jsonb, jsonb, uuid);
CREATE OR REPLACE FUNCTION public.create_report_issue(p_course_id uuid, p_term integer, p_term_label text, p_paper text, p_form jsonb, p_students jsonb, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _id     uuid;
    _at     timestamptz;
    _n      integer;
    _bad    integer;
    _result jsonb;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'create_report_issue');
    if _cached is not null then
        return _cached;
    end if;

    if not fv_owns_course(p_course_id) then
        raise exception 'course not found or not owned' using errcode = 'P0002';
    end if;
    if p_students is null or jsonb_typeof(p_students) <> 'array' or jsonb_array_length(p_students) = 0 then
        raise exception 'no students to issue' using errcode = '22023';
    end if;

    -- Every enrollment must be in this course (withdrawn students may be
    -- issued; a report can go home after a withdrawal).
    select count(*) into _bad
      from jsonb_array_elements(p_students) s
      left join enrollment e on e.id = (s->>'enrollment_id')::uuid and e.course_id = p_course_id
     where e.id is null;
    if _bad > 0 then
        raise exception '% student(s) are not in this course', _bad using errcode = '22023';
    end if;

    insert into report_issue (course_id, term, term_label, paper, form, issued_at, issued_by, student_count)
    values (p_course_id, p_term, nullif(btrim(coalesce(p_term_label, '')), ''),
            coalesce(p_paper, 'letter'), p_form,
            -- A copy sent after it was printed says how long ago that was. Without an age: now, as before.
            case when p_made_ms_ago is null then now() else fv_private.change_time(p_made_ms_ago) end,
            (select auth.uid()), jsonb_array_length(p_students))
    returning id, issued_at, student_count into _id, _at, _n;

    insert into report_issue_student (issue_id, enrollment_id, sheets, hash, html)
    select _id,
           (s->>'enrollment_id')::uuid,
           greatest(1, least(20, coalesce((s->>'sheets')::integer, 1))),
           coalesce(s->>'hash', ''),
           coalesce(s->>'html', '')
      from jsonb_array_elements(p_students) s;

    _result := jsonb_build_object('id', _id, 'issued_at', _at, 'student_count', _n);
    perform fv_idem_store(p_idempotency_key, 'create_report_issue', _result);
    return _result;
end;
$function$;

revoke all on function public.create_report_issue(uuid, integer, text, text, jsonb, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.create_report_issue(uuid, integer, text, text, jsonb, jsonb, uuid, bigint) to authenticated, service_role;

-- PostgREST reads the new argument at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
