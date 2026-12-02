-- The student page says whose each row is on pair and group work (2026-12-02). Group work graded two ways, G5
-- (docs/plans/graded-for-plan.md; docs/decisions/2026-12-02-group-rows-and-student-rows.md).
--
-- THIS FILE DELETES NOTHING AND CHANGES NO ROW. It adds one read-only function, student_submit._row_owner, and
-- replaces student_submit.page with the live definition plus one line that adds that function's answer to each
-- piece it already lists. No grade, no score and no setting changes.
--
-- -- What was missing, and why ----------------------------------------------
-- G1 (PR 2233) lets a teacher grade some rows of a pair or group piece for each student
-- (assessment.collab_config.eachStudent: row ids) and take one member apart on one row (collab_config.apart:
-- student id to row ids). The board Colin approved on Dec 2 labels each row of the returned piece on the student
-- page "You" or "Your Group". The page could not tell which: student_submit.page names every field it sends for a
-- piece and collab_config is not one of them, and the edge function copies only named fields. collab_config cannot
-- be sent whole: it holds the group-mates' ids, gradedSeparately and groupGradeAside (the group's grade, set aside
-- while every member is Missing or Excused).
--
-- -- What it does -----------------------------------------------------------
-- 1. student_submit._row_owner(assessment id, enrollment id) answers {"row_owner": {"mine": [row ids]}} or {}.
--    mine is the piece's eachStudent rows and the rows THIS student is apart on, as lower-case uuids, once each,
--    in uuid order. Nothing else from collab_config: not who the group-mates are, not the rows they are apart on,
--    not gradedSeparately, excludedStudents or groupGradeAside. It answers {} unless all of these hold:
--      - the piece is Pairs or Groups (collab_mode 'pairs' or 'groups') and scored with rows: not points,
--        Complete/Incomplete or DIBELS (score_mode 'points', 'complete', 'dibels' have no rows, and the app's
--        data layer ignores the keys on them: shared/data-group-rows.js);
--      - the student is in one of the piece's pairs or groups, matched as student_submit._group_members matches
--        a member (the list under 'pairs' for Pairs, 'groups' for Groups; lower(member) = enrollment id), but
--        without that function's group_work = 'group' test: who hands in work is not who is graded together;
--      - the student is in neither gradedSeparately nor excludedStudents (a student graded separately has every
--        row to themselves; the app shows no labels then);
--      - mine is not empty. A pair or group piece with no row split for this student sends nothing new, so its
--        page JSON is byte for byte what it is today (the app then shows no labels: Colin, Dec 2).
--    It reads the setting as it is now, not as it was when the grade was returned: a teacher who changes a row's
--    setting after returning a grade changes the label on the student's next page load (Colin, Dec 2).
-- 2. student_submit.page: each listed piece gains "|| _row_owner(a.id, p_enrollment_id)" after its returned
--    grade. Nothing else in the function changes. It stays STABLE SECURITY DEFINER with the same search_path, so
--    its grants (execute to service_role only) are kept by CREATE OR REPLACE.
--
-- -- What a student can learn from it ----------------------------------------
-- Which rows of their own piece are marked for them alone. The eachStudent list is the same for every member and
-- carries no marks. The apart rows are only their own (the key matched is their enrollment id). The page already
-- sends each student only their own score rows (student_submit._returned_grade reads only the session's
-- enrollment); this file does not change that.
--
-- -- The checks it makes first ----------------------------------------------
-- It stops with nothing changed unless student_submit.page is the live definition
-- (migrations/baseline/function-md5.txt, Dec 2) or this file's (a second run), and student_submit._row_owner is
-- absent or this file's. md5 of pg_get_functiondef on PostgreSQL 17:
--   function                     before                            after
--   student_submit.page          0caa34be2c4c9f26f36a6776664d1bfa  b7a634670f440fb67b6470a2c94f8154
--   student_submit._row_owner    (absent)                          559ce9b65f6b8d35be49997fda899532
--
-- -- Order with the app and the edge function ---------------------------------
-- Apply this, then deploy student-submit (card-routes.ts copies row_owner.mine), then release the app. Each step
-- is safe without the next: the edge function before this file finds no row_owner and copies none; the app before
-- the edge function finds none and shows no labels, as today. Nothing reads row_owner but the student page.
--
-- Pre-checks: none needed. The file changes no row and refuses nothing.
--
-- Tested on a throwaway PostgreSQL 17 rebuilt from the repo (scripts/db-rebuild.mjs --check): the proof is
-- migrations/local-test/student-page-row-owner.sql, its record
-- migrations/local-test/sections/2026-12-02-student-page-row-owner.md.
-- Undo: migrations/local-test/student-page-row-owner-undo.sql (the live page back, the new function dropped).
-- At the end it checks that both functions came out at the md5s above and that no client role can run
-- _row_owner; otherwise the whole file rolls back.
--
-- One transaction: all or nothing.

begin;

set local lock_timeout = '5s';

-- -- 1. The checks, before anything changes ---------------------------------
do $guard$
declare
    _page  text := md5(pg_get_functiondef(to_regprocedure('student_submit.page(text,uuid,text)')));
    _owner text := md5(pg_get_functiondef(to_regprocedure('student_submit._row_owner(uuid,uuid)')));
begin
    if _page is null or _page not in ('0caa34be2c4c9f26f36a6776664d1bfa', 'b7a634670f440fb67b6470a2c94f8154') then
        raise exception 'student_submit.page is not the definition this file was written against (found %, expected 0caa34be2c4c9f26f36a6776664d1bfa). Nothing was changed.',
            coalesce(_page, 'absent');
    end if;
    if _owner is not null and _owner <> '559ce9b65f6b8d35be49997fda899532' then
        raise exception 'student_submit._row_owner exists and is not this file''s (found %). Nothing was changed.', _owner;
    end if;
end
$guard$;

-- -- 2. Whose each row is, for one student on one piece ---------------------
CREATE OR REPLACE FUNCTION student_submit._row_owner(p_assessment_id uuid, p_enrollment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
    -- G5 (2026120206): {"row_owner": {"mine": [...]}}, the rows of this pair or group piece marked for this student
    -- alone (eachStudent, and the rows they are apart on), or {} when there are none or they are not linked.
    with a as (
        select case when jsonb_typeof(x.collab_config) = 'object' then x.collab_config else '{}'::jsonb end as cfg,
               case x.collab_mode when 'pairs' then 'pairs' else 'groups' end as list_key
          from assessment x
         where x.id = p_assessment_id
           and x.collab_mode in ('pairs', 'groups')
           and x.score_mode not in ('points', 'complete', 'dibels')),
    linked as (
        select a.cfg from a
         where exists (select 1
                         from jsonb_array_elements(case when jsonb_typeof(a.cfg->a.list_key) = 'array'
                                                        then a.cfg->a.list_key else '[]'::jsonb end) g
                        where jsonb_typeof(g) = 'array'
                          and exists (select 1 from jsonb_array_elements_text(g) m where lower(m) = p_enrollment_id::text))
           and not exists (select 1
                             from jsonb_array_elements(case when jsonb_typeof(a.cfg->'gradedSeparately') = 'array'
                                                            then a.cfg->'gradedSeparately' else '[]'::jsonb end
                                                       || case when jsonb_typeof(a.cfg->'excludedStudents') = 'array'
                                                               then a.cfg->'excludedStudents' else '[]'::jsonb end) s
                            where jsonb_typeof(s) = 'string' and lower(s #>> '{}') = p_enrollment_id::text)),
    rows as (
        select lower(r #>> '{}') as id
          from linked l
         cross join lateral jsonb_array_elements(case when jsonb_typeof(l.cfg->'eachStudent') = 'array'
                                                      then l.cfg->'eachStudent' else '[]'::jsonb end) r
         where jsonb_typeof(r) = 'string'
        union
        select lower(r #>> '{}')
          from linked l
         cross join lateral jsonb_each(case when jsonb_typeof(l.cfg->'apart') = 'object'
                                            then l.cfg->'apart' else '{}'::jsonb end) p
         cross join lateral jsonb_array_elements(case when jsonb_typeof(p.value) = 'array'
                                                      then p.value else '[]'::jsonb end) r
         where lower(p.key) = p_enrollment_id::text
           and jsonb_typeof(r) = 'string'),
    mine as (
        select distinct id::uuid as id from rows
         where id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    select coalesce((select jsonb_build_object('row_owner', jsonb_build_object('mine', jsonb_agg(m.id order by m.id)))
                       from mine m
                     having count(*) > 0), '{}'::jsonb);
$function$;

revoke all on function student_submit._row_owner(uuid, uuid) from public;

-- -- 3. student_submit.page: the live definition, plus _row_owner on each piece --
CREATE OR REPLACE FUNCTION student_submit.page(p_session_token text, p_enrollment_id uuid, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in      jsonb := _session_class(p_session_token, p_enrollment_id);
    _course  course%rowtype;
    _today   date;
    _weights numeric;
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    select * into _course from course where id = (_in->>'course_id')::uuid;
    -- 2026111720: Show Overall Grade as this student has it (their own, or the class's when they have none).
    -- Every read of _course.show_my_learning below is this student's value.
    _course.show_my_learning := coalesce((select e.show_overall_grade from enrollment e where e.id = p_enrollment_id),
                                         _course.show_my_learning);
    _today := (now() at time zone public._fv_timezone(_course.timezone))::date;
    -- What the class's category weights total: 100, or null with no categories.
    select sum(k.weight) into _weights from category k where k.course_id = _course.id;

    return jsonb_build_object(
        'ok', true, 'v', 1,
        'expires_at', _in->'expires_at',
        'student', (select jsonb_build_object('enrollment_id', e.id,
                                              'first_name', coalesce(nullif(btrim(s.preferred_name), ''), s.first_name))
                      from enrollment e join student s on s.id = e.student_id where e.id = p_enrollment_id),
        'course', jsonb_build_object(
            'name', _course.name, 'block', _course.block, 'grading_system', _course.grading_system,
            'grading_scale', _course.grading_scale, 'level_order', _course.level_order,
            'round_percent', _course.round_percent,
            -- The name the class's teacher signed up with, and nothing else of theirs.
            'teacher_name', (select nullif(t.display_name, '') from teacher t where t.id = _course.teacher_id)),
        'classes', _session_classes((_in->>'session_id')::uuid),
        'tags', coalesce((
            select jsonb_object_agg(t.id::text, jsonb_build_object('label', t.label, 'code', t.code,
                                                                   'i_can', to_jsonb(t.i_can_statements)))
              from tag t join section s on s.id = t.section_id
             where s.course_id = _course.id and s.removed_at is null), '{}'::jsonb),
        'rubrics', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id', r.id, 'name', r.name, 'style', r.style, 'scale', r.scale,
                       'criteria', coalesce((
                           select jsonb_agg(jsonb_build_object(
                                      'id', cr.id, 'name', cr.name, 'weight', cr.weight,
                                      'level_1_value', cr.level_1_value, 'level_2_value', cr.level_2_value,
                                      'level_3_value', cr.level_3_value, 'level_4_value', cr.level_4_value,
                                      'level_1_descriptor', cr.level_1_descriptor, 'level_2_descriptor', cr.level_2_descriptor,
                                      'level_3_descriptor', cr.level_3_descriptor, 'level_4_descriptor', cr.level_4_descriptor,
                                      'level_5_descriptor', cr.level_5_descriptor, 'level_6_descriptor', cr.level_6_descriptor,
                                      -- The competencies this row counts toward, only those still on the class.
                                      'tag_ids', coalesce((select jsonb_agg(x.tag_id order by x.tag_id)
                                                             from criterion_tag x
                                                             join tag t on t.id = x.tag_id
                                                             join section s on s.id = t.section_id
                                                            where x.criterion_id = cr.id
                                                              and s.course_id = _course.id and s.removed_at is null), '[]'::jsonb),
                                      'checks', coalesce((
                                          select jsonb_agg(jsonb_build_object('id', ck.id, 'level', ck.level, 'label', ck.label)
                                                           order by ck.level, ck.display_order, ck.id)
                                            from criterion_check ck where ck.criterion_id = cr.id), '[]'::jsonb))
                                    order by cr.display_order, cr.id)
                             from criterion cr where cr.rubric_id = r.id), '[]'::jsonb)) order by r.id)
              from rubric r
             where r.course_id = _course.id
               and exists (select 1 from assessment a where a.rubric_id = r.id
                              and student_submit._listed(a, _today))), '[]'::jsonb),
        'assessments', coalesce((
            select jsonb_agg(
                       jsonb_build_object(
                           'id', a.id, 'title', a.title, 'date', a.date_assigned, 'due_date', a.due_date,
                           'score_mode', a.score_mode, 'max_points', a.max_points, 'weight', a.weight,
                           'students_see_factored', a.students_see_factored,
                           'rubric_id', a.rubric_id, 'created_at', a.created_at,
                           'tag_ids', coalesce((select jsonb_agg(x.tag_id order by x.tag_id)
                                                  from assessment_tag x
                                                  join tag t on t.id = x.tag_id
                                                  join section s on s.id = t.section_id
                                                 where x.assessment_id = a.id and s.removed_at is null), '[]'::jsonb),
                           'description', nullif(a.description, ''),
                           'module_name', (select m.name from module m where m.id = a.module_id and m.course_id = _course.id),
                           'category_name', k.name,
                           -- What the category counts toward the course grade as the class is set
                           -- up, or null where no percent would be true (the header says when).
                           'category_percent', case when a.score_mode = 'dibels' then null
                                                    when k.weight = 0 then 0
                                                    when _course.grading_system in ('letter', 'both') and _weights = 100 then k.weight
                                               end,
                           -- The Ministry's seven, in its order, named as shared/constants.js names them.
                           'core_competencies', coalesce((
                               select jsonb_agg(jsonb_build_object('id', cc.id, 'name', cc.name) order by cc.ord)
                                 from (values (1, 'COM', 'Communicating'),
                                              (2, 'COL', 'Collaborating'),
                                              (3, 'CT',  'Creative Thinking'),
                                              (4, 'CRT', 'Critical & Reflective Thinking'),
                                              (5, 'PPI', 'Personal & Cultural Identity'),
                                              (6, 'PAR', 'Personal Awareness & Responsibility'),
                                              (7, 'SAR', 'Social Awareness & Responsibility')) as cc(ord, id, name)
                                where cc.id = any (a.core_competency_ids)), '[]'::jsonb),
                           -- Handouts and Links (2026111170): what the teacher put on the piece, the
                           -- ready ones only, in the order added
                           'resources', coalesce((
                               select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'title', r.title,
                                                                   'url', r.url, 'page_count', r.page_count)
                                                order by r.position, r.created_at, r.id)
                                 from assessment_resource r
                                where r.assessment_id = a.id and r.status = 'ready'), '[]'::jsonb))
                       -- E9: the piece's category id, only when Show My Learning is on
                       || case when _course.show_my_learning then jsonb_build_object('category_id', k.id) else '{}'::jsonb end
                       || _returned_grade(p_enrollment_id, a.id)
                       -- G5 (2026120206): on pair or group work, the rows marked for this student alone
                       || _row_owner(a.id, p_enrollment_id)
                     order by a.date_assigned nulls first, a.display_order, a.created_at, a.id)
              from assessment a
              left join category k on k.id = a.category_id and k.course_id = _course.id
             where a.course_id = _course.id
               and student_submit._listed(a, _today)), '[]'::jsonb))
        -- E9: Show My Learning on: the class's own settings, categories, folders and learning map
        -- (get_class_bundle's shapes; no tag source_text). Off: nothing is added.
        || case when _course.show_my_learning then jsonb_build_object(
               'show_my_learning', true,
               'learning', jsonb_build_object(
                   -- E9: the twelve calculation and grading-style columns of course, and no other
                   'course', jsonb_build_object(
                       'grading_system', _course.grading_system, 'calc_method', _course.calc_method,
                       'decay_weight', _course.decay_weight, 'recent_score_limit', _course.recent_score_limit,
                       'grading_scale', _course.grading_scale, 'category_weights', _course.category_weights,
                       'round_percent', _course.round_percent, 'level_order', _course.level_order,
                       'reporting_terms', _course.reporting_terms, 'timezone', _course.timezone,
                       'folders_count_as_one', _course.folders_count_as_one,
                       'courses_count_equally', _course.courses_count_equally,
                       -- 20261112: the class's grade level, so the device rounds the course % as the
                       -- teacher's app does when Round to Whole Percent was never chosen (grades 10-12)
                       'grade_level', _course.grade_level),
                   -- 20261112: the competencies each rubric scores as a whole (rubric_tag), for the
                   -- rubrics this page lists, only those still on the class; a rubric with none is left out
                   'rubric_tags', coalesce((
                       select jsonb_object_agg(w.rubric_id::text, w.tag_ids)
                         from (select rt.rubric_id, jsonb_agg(rt.tag_id order by rt.tag_id) as tag_ids
                                 from rubric_tag rt
                                 join rubric r on r.id = rt.rubric_id and r.course_id = _course.id
                                 join tag t on t.id = rt.tag_id
                                 join section s on s.id = t.section_id
                                where s.course_id = _course.id and s.removed_at is null
                                  and exists (select 1 from assessment a where a.rubric_id = r.id
                                                 and student_submit._listed(a, _today))
                                group by rt.rubric_id) w), '{}'::jsonb),
                   -- E9: every category of the class, as the bundle sends them
                   'categories', coalesce((
                       select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'weight', c.weight,
                                                           'display_order', c.display_order, 'calc_mode', c.calc_mode)
                                        order by c.display_order, c.id)
                         from category c where c.course_id = _course.id), '[]'::jsonb),
                   -- E9: this student's own hand-set levels, as the bundle sends them, without the teacher's reason
                   'section_overrides', coalesce((
                       select jsonb_object_agg(o.section_id::text, jsonb_build_object('level', o.level, 'date', o.updated_at))
                         from section_override o where o.enrollment_id = p_enrollment_id), '{}'::jsonb),
                   -- E9: the class's folders, as the bundle sends them
                   'competency_groups', coalesce((
                       select jsonb_agg(jsonb_build_object('id', cg.id, 'name', cg.name, 'color', cg.color,
                                                           'display_order', cg.display_order,
                                                           'counts_as_one', cg.counts_as_one)
                                        order by cg.display_order, cg.name)
                         from competency_group cg where cg.course_id = _course.id), '[]'::jsonb),
                   -- E9: the learning map: subjects, their sections not removed, their tags, in the bundle's order
                   'subjects', coalesce((
                       select jsonb_agg(jsonb_build_object(
                                  'id', subj.id, 'name', subj.name, 'display_order', subj.display_order,
                                  'sections', coalesce((
                                      select jsonb_agg(jsonb_build_object(
                                                 'id', sec.id, 'name', sec.name, 'display_order', sec.display_order,
                                                 'competency_group_id', sec.competency_group_id,
                                                 'tags', coalesce((
                                                     select jsonb_agg(jsonb_build_object(
                                                                'id', t.id, 'code', t.code, 'label', t.label,
                                                                'i_can_text', t.i_can_text,
                                                                'i_can_statements', to_jsonb(t.i_can_statements),
                                                                'bank_id', t.bank_id, 'display_order', t.display_order)
                                                            order by t.display_order, t.label)
                                                       from tag t where t.section_id = sec.id), '[]'::jsonb))
                                             order by sec.display_order, sec.name)
                                        from section sec
                                       where sec.subject_id = subj.id and sec.course_id = _course.id
                                         and sec.removed_at is null), '[]'::jsonb))
                                order by subj.display_order, subj.name)
                         from subject subj where subj.course_id = _course.id), '[]'::jsonb)))
           else '{}'::jsonb end;
end;
$function$;

-- -- 4. The checks after: each function came out as the baseline records it ----
-- md5 of pg_get_functiondef as migrations/baseline/function-md5.txt holds it after this file. Any other answer
-- raises, and the whole transaction rolls back: nothing is changed.
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            ('student_submit.page(text,uuid,text)',      'b7a634670f440fb67b6470a2c94f8154'),
            ('student_submit._row_owner(uuid,uuid)',     '559ce9b65f6b8d35be49997fda899532')
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written (found %, expected %). Nothing was changed.',
                _f.fn, coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent'), _f.becomes;
        end if;
    end loop;
    if has_function_privilege('anon', 'student_submit._row_owner(uuid,uuid)', 'execute')
       or has_function_privilege('authenticated', 'student_submit._row_owner(uuid,uuid)', 'execute') then
        raise exception 'student_submit._row_owner can be run by a client role. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
