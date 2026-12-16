-- student-sees-excused-score-undo.sql: puts student_submit._returned_grade back as it was before
-- 2026121609_student_sees_excused_score.sql (Excused hides the grade again). Same guards, the other way. Never needed
-- unless Colin asks; reads nothing and rewrites no row.

begin;
set local lock_timeout = '5s';

do $guard$
declare
    _md5 text := md5(pg_get_functiondef('student_submit._returned_grade(uuid,uuid)'::regprocedure));
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'undo: expected PostgreSQL 17, found %', current_setting('server_version');
    end if;
    if _md5 not in ('8e9e5d14f15206b58d3c2c319f27493d', '21706ae9eec783107d9da24e52e1855a') then
        raise exception 'undo: _returned_grade is not the expected body (md5 %); nothing changed', _md5;
    end if;
end
$guard$;

CREATE OR REPLACE FUNCTION student_submit._returned_grade(p_enrollment_id uuid, p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    select jsonb_build_object(
               'status', s.status,
               'returned_at', g.returned_at,
               'updated_at', g.updated_at,
               'seen_at', g.seen_at,
               -- Missing and Excused win at once: no result is sent while
               -- either is on the piece, whatever was returned before.
               -- Otherwise only the part the work's scoring uses now, so the
               -- student page never sees a row the teacher's screens hide.
               'grade', case when s.status in ('NS', 'EXC') then null else public._grade_copy_in_use(
                            case when g.returned_at is null then null
                                 when g.is_draft then g.returned_copy
                                 else public._grade_copy(p_enrollment_id, p_assessment_id) end, p_assessment_id) end,
               'previous', case when s.status in ('NS', 'EXC') then null else public._grade_copy_in_use(
                            case when g.returned_at is not null then g.previous_copy end, p_assessment_id) end)
      from (select 1) one
      left join score s on s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id
      left join grade_return g on g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id
           -- a DIBELS benchmark is a reading record, not a grade that is returned: a row it
           -- has from before it was DIBELS is not read (2026110905)
           and not exists (select 1 from assessment a where a.id = p_assessment_id and a.score_mode = 'dibels');
$function$;

do $check$
begin
    if md5(pg_get_functiondef('student_submit._returned_grade(uuid,uuid)'::regprocedure)) <> '21706ae9eec783107d9da24e52e1855a' then
        raise exception 'undo: the old body did not land';
    end if;
end
$check$;

commit;
